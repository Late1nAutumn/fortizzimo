import { EventEmitter } from 'node:events';
import { REPEAT_MODE, SETTING } from '../../shared/constants/index.js';

function shuffled(n, first) {
  const arr = Array.from({ length: n }, (_, i) => i).filter((i) => i !== first);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return first != null && first >= 0 && first < n ? [first, ...arr] : arr;
}

/**
 * Play queue (design §3.1 queueService). Items: {library_id, rel_key, sub_index, snap_*}.
 * Persistence is injected so the logic is unit-testable.
 */
export function createQueueService({ queueRepo, settings }) {
  const ev = new EventEmitter();
  let items = queueRepo ? queueRepo.load() : [];
  let currentIndex = settings ? settings.get(SETTING.PLAYER_CURRENT_INDEX, items.length ? 0 : -1) : -1;
  let shuffle = settings ? settings.get(SETTING.PLAYER_SHUFFLE, false) : false;
  let repeat = settings ? settings.get(SETTING.PLAYER_REPEAT, REPEAT_MODE.OFF) : REPEAT_MODE.OFF;
  let shuffleOrder = settings ? settings.get(SETTING.PLAYER_SHUFFLE_ORDER, null) : null;
  if (currentIndex >= items.length) currentIndex = items.length ? 0 : -1;
  if (!Array.isArray(shuffleOrder) || shuffleOrder.length !== items.length) shuffleOrder = shuffled(items.length, currentIndex);

  function persist(itemsChanged) {
    if (itemsChanged && queueRepo) queueRepo.save(items);
    if (settings) {
      settings.set(SETTING.PLAYER_CURRENT_INDEX, currentIndex);
      settings.set(SETTING.PLAYER_SHUFFLE, shuffle);
      settings.set(SETTING.PLAYER_REPEAT, repeat);
      settings.set(SETTING.PLAYER_SHUFFLE_ORDER, shuffleOrder);
    }
  }

  // Play order and its inverse, cached until the next edit (next/prev are called per item).
  let orderCache = null;
  function order() {
    if (!orderCache) {
      const list = shuffle ? shuffleOrder : items.map((_, i) => i);
      const pos = new Map();
      list.forEach((v, i) => pos.set(v, i));
      orderCache = { list, pos };
    }
    return orderCache;
  }

  function changed(itemsChanged = true, extra = {}) {
    orderCache = null;
    persist(itemsChanged);
    ev.emit('changed', { itemsChanged, ...extra });
  }

  // Remap shuffle order after index-changing edits: mapFn(oldIndex) -> newIndex | null.
  function remapOrder(mapFn, appended = []) {
    shuffleOrder = shuffleOrder.map(mapFn).filter((i) => i != null);
    if (appended.length) {
      const pos = shuffleOrder.indexOf(currentIndex);
      const rest = shuffled(appended.length, null).map((k) => appended[k]);
      shuffleOrder.splice(pos + 1, 0, ...rest);
    }
  }

  return {
    on: (e, cb) => ev.on(e, cb),
    get: () => ({ items, currentIndex, shuffle, repeat }),
    item: (i) => items[i] || null,
    length: () => items.length,
    getCurrentIndex: () => currentIndex,
    setCurrentIndex(i) {
      currentIndex = i;
      persist(false);
      ev.emit('changed', { itemsChanged: false });
    },
    replace(newItems, startIndex = 0) {
      items = [...newItems];
      currentIndex = items.length ? Math.min(Math.max(0, startIndex), items.length - 1) : -1;
      shuffleOrder = shuffled(items.length, currentIndex);
      changed(true, { replaced: true });
    },
    append(newItems) {
      const start = items.length;
      items = [...items, ...newItems];
      if (currentIndex < 0 && items.length) currentIndex = 0;
      remapOrder((i) => i, newItems.map((_, k) => start + k));
      if (shuffleOrder.length !== items.length) shuffleOrder = shuffled(items.length, currentIndex);
      changed();
    },
    insertNext(newItems) {
      const at = currentIndex < 0 ? 0 : currentIndex + 1;
      const n = newItems.length;
      items = [...items.slice(0, at), ...newItems, ...items.slice(at)];
      if (currentIndex < 0 && items.length) currentIndex = 0;
      shuffleOrder = shuffleOrder.map((i) => (i >= at ? i + n : i));
      const pos = shuffleOrder.indexOf(currentIndex);
      shuffleOrder.splice(pos + 1, 0, ...newItems.map((_, k) => at + k));
      if (shuffleOrder.length !== items.length) shuffleOrder = shuffled(items.length, currentIndex);
      changed();
    },
    remove(indices) {
      const del = new Set(indices);
      const map = [];
      let k = 0;
      items.forEach((_, i) => {
        map[i] = del.has(i) ? null : k++;
      });
      items = items.filter((_, i) => !del.has(i));
      if (currentIndex >= 0) {
        if (del.has(currentIndex)) {
          // Keep pointing at the item that followed the removed current one.
          let j = currentIndex;
          while (j < map.length && map[j] == null) j++;
          currentIndex = j < map.length ? map[j] : items.length - 1;
        } else {
          currentIndex = map[currentIndex];
        }
      }
      remapOrder((i) => map[i]);
      changed();
    },
    move(from, to) {
      if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return;
      const map = items.map((_, i) => i);
      const [it] = items.splice(from, 1);
      items.splice(to, 0, it);
      const [m] = map.splice(from, 1);
      map.splice(to, 0, m);
      const inv = [];
      map.forEach((oldI, newI) => {
        inv[oldI] = newI;
      });
      currentIndex = currentIndex >= 0 ? inv[currentIndex] : currentIndex;
      remapOrder((i) => inv[i]);
      changed();
    },
    clear() {
      items = [];
      currentIndex = -1;
      shuffleOrder = [];
      changed();
    },
    nextIndex(from, { userInitiated = false } = {}) {
      if (!items.length) return null;
      if (repeat === REPEAT_MODE.ONE && !userInitiated) return from;
      const { list, pos: p } = order();
      const pos = p.has(from) ? p.get(from) : -1;
      if (pos + 1 < list.length) return list[pos + 1];
      return repeat === REPEAT_MODE.ALL || (repeat === REPEAT_MODE.ONE && userInitiated) ? list[0] : null;
    },
    prevIndex(from) {
      if (!items.length) return null;
      const { list, pos: p } = order();
      const pos = p.has(from) ? p.get(from) : -1;
      if (pos > 0) return list[pos - 1];
      return repeat === REPEAT_MODE.OFF ? null : list[list.length - 1];
    },
    setShuffle(b) {
      shuffle = !!b;
      if (shuffle) shuffleOrder = shuffled(items.length, currentIndex);
      changed(false);
    },
    setRepeat(mode) {
      repeat = mode;
      changed(false);
    },
  };
}
