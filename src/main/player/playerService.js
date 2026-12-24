import fs from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import {
  PLAYER_STATUS,
  PLAYER_ERROR_REASON,
  REPEAT_MODE,
  SETTING,
  PREV_RESTART_THRESHOLD_SEC,
  SEEK_END_MARGIN_SEC,
  POSITION_PUSH_INTERVAL_MS,
  POSITION_PERSIST_INTERVAL_MS,
  DEFAULT_VOLUME,
  SKIP_ERROR_EVENTS_MAX,
  RUN_MAX_ITEMS,
  END_FILE_GRACE_MS,
  RESOLVE_STOP_OLD_MS,
} from '../../shared/constants/index.js';
import { longPathPrefix } from '../../shared/pathUtil.js';
import { describeQuality } from '../../shared/quality.js';
import { planRun, locate } from './runPlanner.js';

const OPT_NONE = 'none';

function fmtOpt(sec) {
  return sec == null ? OPT_NONE : sec.toFixed(6);
}

/**
 * Playback state machine (design §5.6). Gapless CUE runs are single mpv entries; track
 * changes inside a run are logical (driven by time-pos).
 */
export function createPlayerService({ mpv, queue, browseRepo, libraryService, settings, log, toast, coverDataUrl }) {
  const ev = new EventEmitter();
  // FR-67: a restored queue comes back paused at the saved position (nothing loaded yet).
  let status = queue.getCurrentIndex() >= 0 ? PLAYER_STATUS.PAUSED : PLAYER_STATUS.STOPPED;
  let volume = settings.get(SETTING.PLAYER_VOLUME, DEFAULT_VOLUME);
  let muted = settings.get(SETTING.PLAYER_MUTED, false);
  let positionSec = settings.get(SETTING.PLAYER_POSITION_SEC, 0);
  const entries = new Map(); // mpv playlist_entry_id -> entry
  let curEntryId = null;
  let prefetchEntryId = null;
  let loaded = false;
  let lastPush = 0;
  let lastPersist = 0;
  let lastTrackKey = null;
  let artworkDataUrl = null;
  let generation = 0; // bumps on every explicit load; stale async work checks it
  // Waiting for data (a sleeping or slow drive). Each flag covers one phase; see isWaiting().
  let resolving = false; // checking that the file exists, nothing sent to mpv yet
  let holdPause = false; // the user paused while resolving
  let loading = false; // loadfile sent, no sound yet
  let ending = false; // the last entry ended, about to stop or continue
  let coreIdle = false; // mpv produces no audio (also true while paused)
  let seeking = false;
  let mpvEntryId = null; // the entry mpv last started
  let lastWaiting = false;

  function isWaiting() {
    if (resolving || loading) return true;
    if (!loaded || ending) return false;
    return seeking || (coreIdle && status === PLAYER_STATUS.PLAYING);
  }

  // ---- item resolution
  function itemFor(queueIndex) {
    const q = queue.item(queueIndex);
    if (!q) return null;
    const t = browseRepo.trackByRef({ libraryId: q.library_id, relKey: q.rel_key, subIndex: q.sub_index });
    if (!t) return { queueIndex, missing: true, title: q.snap_title };
    const absPath = libraryService.resolveTrackPath(t.library_id, t.rel_path);
    return {
      queueIndex,
      trackId: t.id,
      track: t,
      absPath,
      fileKey: `${t.library_id}|${t.rel_key}`,
      startSec: t.start_sec || 0,
      endSec: t.end_sec,
      durationSec: t.duration_sec ?? (t.file_duration != null ? t.file_duration - (t.start_sec || 0) : null),
      isCue: t.sub_index > 0,
      libraryId: t.library_id,
      title: t.title,
    };
  }

  async function checkPlayable(it) {
    if (!it) return PLAYER_ERROR_REASON.MISSING;
    if (it.missing) return PLAYER_ERROR_REASON.MISSING;
    if (!libraryService.isOnline(it.libraryId)) return PLAYER_ERROR_REASON.OFFLINE;
    try {
      await fs.access(it.absPath);
      return null;
    } catch {
      return PLAYER_ERROR_REASON.MISSING;
    }
  }

  function keyOf(idx) {
    const q = queue.item(idx);
    return q ? `${q.library_id}|${q.sub_index}|${q.rel_key}` : null;
  }

  // The queue item whose audio mpv is actually producing (survives index shifts on edits).
  let playingKey = null;
  function setPlaying(idx) {
    playingKey = keyOf(idx);
    if (idx !== queue.getCurrentIndex()) queue.setCurrentIndex(idx);
  }

  // Report skipped tracks once per request (avoids a toast storm on large offline queues).
  function reportSkips(skipped) {
    if (!skipped.length) return;
    for (const s of skipped) log.warn(`skip ${s.reason}: ${s.title} (${s.absPath || ''})`);
    toast(
      'warn',
      skipped.length === 1 ? `Skipped unavailable track: ${skipped[0].title}` : `Skipped ${skipped.length} unavailable tracks`,
    );
    for (const s of skipped.slice(0, SKIP_ERROR_EVENTS_MAX)) ev.emit('error', { ref: s.ref, title: s.title, reason: s.reason });
  }

  function skipInfo(it, reason) {
    const q = it ? queue.item(it.queueIndex) : null;
    return {
      title: it?.title || it?.track?.title || 'Unknown track',
      absPath: it?.absPath,
      reason,
      ref: q ? { libraryId: q.library_id, relKey: q.rel_key, subIndex: q.sub_index } : null,
    };
  }

  // Find the first playable index starting at idx, following next() order.
  async function findPlayable(idx, { userInitiated }) {
    const n = queue.length();
    const skipped = [];
    let cur = idx;
    let found = null;
    for (let tries = 0; cur != null && tries < n; tries++) {
      const it = itemFor(cur);
      const reason = await checkPlayable(it);
      if (!reason) {
        found = it;
        break;
      }
      skipped.push(skipInfo(it, reason));
      const nx = queue.nextIndex(cur, { userInitiated: true });
      if (nx === idx) break;
      cur = nx;
    }
    reportSkips(skipped);
    if (!found && userInitiated !== false) toast('warn', 'Nothing playable in queue');
    return found;
  }

  function buildEntry(first) {
    const repeatOne = queue.get().repeat === REPEAT_MODE.ONE;
    const order = [first];
    if (!repeatOne && first.isCue) {
      let prev = first.queueIndex;
      for (;;) {
        const nx = queue.nextIndex(prev, { userInitiated: false });
        if (nx == null || nx === first.queueIndex) break;
        const it = itemFor(nx);
        if (!it || it.missing || it.fileKey !== first.fileKey) break;
        order.push(it);
        if (order.length > RUN_MAX_ITEMS) break;
        prev = nx;
      }
    }
    return planRun(order, { repeatOne });
  }

  function loadOptions(entry, startOverride) {
    const start = startOverride ?? entry.startSec;
    const opts = [`start=${fmtOpt(start)}`];
    if (entry.endSec != null) opts.push(`end=${fmtOpt(entry.endSec)}`);
    return opts.join(',');
  }

  async function loadfile(entry, mode, startOverride) {
    const r = await mpv.command(['loadfile', longPathPrefix(entry.path), mode, '-1', loadOptions(entry, startOverride)]);
    const id = r?.playlist_entry_id ?? null;
    if (id != null) entries.set(id, entry);
    return id;
  }

  async function removeFromMpv(id) {
    entries.delete(id);
    try {
      const pl = await mpv.getProperty('playlist');
      const pos = pl.findIndex((p) => p.id === id);
      if (pos >= 0) await mpv.command(['playlist-remove', pos]);
    } catch {
      // ignore: entry already gone
    }
  }

  function currentEntry() {
    return curEntryId != null ? entries.get(curEntryId) : null;
  }

  // ---- state push
  function currentTrackDto() {
    const idx = queue.getCurrentIndex();
    const it = idx >= 0 ? itemFor(idx) : null;
    if (!it || it.missing) {
      const q = idx >= 0 ? queue.item(idx) : null;
      return q ? { id: null, title: q.snap_title, artist: q.snap_artist, album: q.snap_album, durationSec: q.snap_duration_sec, albumId: null } : null;
    }
    const t = it.track;
    return {
      id: t.id,
      ref: { libraryId: t.library_id, relKey: t.rel_key, subIndex: t.sub_index },
      title: t.title, artist: t.artist, album: t.album, albumId: t.album_id,
      durationSec: it.durationSec, format: t.ext, isCue: t.sub_index > 0,
      quality: describeQuality({
        format: t.ext, codec: t.codec, sampleRate: t.sample_rate, bitDepth: t.bit_depth, channels: t.channels, bitrate: t.bitrate,
      }),
    };
  }

  function getState() {
    const q = queue.get();
    const track = currentTrackDto();
    return {
      status, currentIndex: q.currentIndex, track,
      positionSec, durationSec: track?.durationSec ?? null,
      volume, muted, repeat: q.repeat, shuffle: q.shuffle,
      artworkDataUrl, waiting: isWaiting(),
    };
  }

  function pushWaiting() {
    if (isWaiting() !== lastWaiting) push(true);
  }

  function push(force = false) {
    const now = Date.now();
    if (!force && now - lastPush < POSITION_PUSH_INTERVAL_MS) return;
    lastPush = now;
    const s = getState();
    lastWaiting = s.waiting;
    const key = s.track ? `${s.track.id}` : '';
    if (key !== lastTrackKey) {
      lastTrackKey = key;
      artworkDataUrl = s.track?.albumId ? coverDataUrl(s.track.albumId) : null;
      s.artworkDataUrl = artworkDataUrl;
    }
    ev.emit('state', s);
    if (now - lastPersist > POSITION_PERSIST_INTERVAL_MS) {
      lastPersist = now;
      settings.set(SETTING.PLAYER_POSITION_SEC, positionSec);
    }
  }

  // ---- loading
  let prefetching = false;

  async function loadAt(idx, { relStart = 0, userInitiated = true, paused = false } = {}) {
    const gen = ++generation;
    prefetching = false;
    // Show the new track at once: checking the file can take seconds on a sleeping drive.
    entries.clear();
    prefetchEntryId = null;
    curEntryId = null;
    loaded = false;
    loading = false;
    ending = false;
    resolving = true;
    holdPause = paused;
    setPlaying(idx);
    positionSec = relStart;
    status = paused ? PLAYER_STATUS.PAUSED : PLAYER_STATUS.PLAYING;
    push(true);
    // Do not let the old track play on under the new title.
    const stopOld = setTimeout(() => mpv.command(['stop']).catch(() => {}), RESOLVE_STOP_OLD_MS);
    let it;
    try {
      it = await findPlayable(idx, { userInitiated });
    } finally {
      clearTimeout(stopOld);
    }
    if (gen !== generation) return;
    if (!it) {
      await stop();
      return;
    }
    const entry = buildEntry(it);
    // A seek while resolving moved positionSec; a skipped-to track starts from its beginning.
    if (it.queueIndex !== idx) positionSec = 0;
    setPlaying(it.queueIndex);
    resolving = false;
    loading = true;
    loaded = true;
    try {
      const startAbs = it.startSec + positionSec;
      await mpv.setProperty('pause', holdPause);
      if (gen !== generation) return;
      const id = await loadfile(entry, 'replace', startAbs);
      if (gen !== generation) return;
      curEntryId = id;
      prefetchNext();
    } catch (e) {
      if (gen !== generation) return;
      log.error(`loadfile failed: ${e.message}`);
      toast('error', 'Playback engine unavailable');
      status = PLAYER_STATUS.STOPPED;
      loaded = false;
      loading = false;
    }
    push(true);
  }

  // Append the next run to mpv's playlist so mpv can switch files gaplessly.
  async function prefetchNext() {
    const cur = currentEntry();
    if (!cur || prefetchEntryId != null || prefetching) return;
    prefetching = true;
    const gen = generation;
    const curId = curEntryId;
    const stale = () => gen !== generation || curEntryId !== curId;
    try {
      const lastIdx = cur.items[cur.items.length - 1].queueIndex;
      const nx = queue.nextIndex(lastIdx, { userInitiated: false });
      if (nx == null) return;
      const it = await findPlayable(nx, { userInitiated: false });
      if (!it || stale()) return;
      const id = await loadfile(buildEntry(it), 'append', null);
      if (stale()) {
        await removeFromMpv(id);
        return;
      }
      prefetchEntryId = id;
    } catch (e) {
      log.warn(`prefetch failed: ${e.message}`);
    } finally {
      if (gen === generation) prefetching = false;
    }
  }

  // Re-plan after queue edits (design §5.6).
  async function replan() {
    const cur = currentEntry();
    if (!loaded || !cur) return;
    const gen = generation;
    const curId = curEntryId;
    const idx = queue.getCurrentIndex();
    if (idx < 0) {
      await stop();
      return;
    }
    // The playing item was removed/replaced: start the item now at the current index.
    if (keyOf(idx) !== playingKey) {
      await loadAt(idx, { userInitiated: false });
      return;
    }
    const it = itemFor(idx);
    if (prefetchEntryId != null) {
      const pid = prefetchEntryId;
      prefetchEntryId = null;
      await removeFromMpv(pid);
    }
    if (gen !== generation || curEntryId !== curId) return;
    if (it && !it.missing && it.fileKey === cur.fileKey) {
      // Same item, possibly new neighbours: refresh the run's tail. Only the end can change in place.
      const fresh = buildEntry(it);
      cur.items = fresh.items;
      cur.endSec = fresh.endSec;
      try {
        await mpv.setProperty('file-local-options/end', fmtOpt(fresh.endSec));
      } catch (e) {
        log.warn(`set end failed: ${e.message}`);
      }
      if (gen !== generation || curEntryId !== curId) return;
    }
    prefetchNext();
  }

  // Current entry ended without mpv moving to a prefetched entry: continue or stop.
  function afterCurrentEnded(entry, id) {
    ending = true;
    loading = false;
    setTimeout(() => {
      if (curEntryId !== id) return; // the prefetched entry started meanwhile
      const lastIdx = entry.items[entry.items.length - 1].queueIndex;
      const nx = queue.nextIndex(lastIdx, { userInitiated: false });
      if (nx != null) loadAt(nx, { userInitiated: false });
      else stopState();
    }, END_FILE_GRACE_MS);
  }

  // ---- mpv events
  mpv.on('event', async (msg) => {
    if (msg.event === 'start-file') {
      const id = msg.playlist_entry_id;
      mpvEntryId = id;
      if (id != null && id === prefetchEntryId) {
        ending = false;
        curEntryId = id;
        prefetchEntryId = null;
        const e = entries.get(id);
        if (e) setPlaying(e.items[0].queueIndex);
        positionSec = 0;
        // Drop finished entries so the current one is always at index 0.
        try {
          const pl = await mpv.getProperty('playlist');
          const pos = pl.findIndex((p) => p.id === id);
          for (let i = 0; i < pos; i++) await mpv.command(['playlist-remove', 0]);
        } catch {
          // ignore
        }
        for (const k of [...entries.keys()]) if (k !== id) entries.delete(k);
        push(true);
      }
    } else if (msg.event === 'file-loaded') {
      prefetchNext();
    } else if (msg.event === 'playback-restart') {
      if (loading && mpvEntryId === curEntryId) {
        loading = false;
        pushWaiting();
      }
    } else if (msg.event === 'end-file') {
      const id = msg.playlist_entry_id;
      const e = entries.get(id);
      if (!e || id !== curEntryId) {
        if (msg.reason === 'error' && e) reportSkips([skipInfo(itemFor(e.items[0].queueIndex), PLAYER_ERROR_REASON.DECODE)]);
        return;
      }
      if (msg.reason === 'error') {
        reportSkips([skipInfo(itemFor(e.items[0].queueIndex), PLAYER_ERROR_REASON.DECODE)]);
        afterCurrentEnded(e, id);
      } else if (msg.reason === 'eof') {
        afterCurrentEnded(e, id);
      }
    }
  });

  function stopState() {
    status = PLAYER_STATUS.STOPPED;
    loaded = false;
    resolving = false;
    loading = false;
    ending = false;
    curEntryId = null;
    positionSec = 0;
    settings.set(SETTING.PLAYER_POSITION_SEC, 0);
    push(true);
  }

  mpv.observe('time-pos', (t) => {
    if (t == null || !loaded) return;
    const e = currentEntry();
    if (!e) return;
    const loc = locate(e, t);
    positionSec = loc.relSec;
    if (loc.queueIndex !== queue.getCurrentIndex() && queue.item(loc.queueIndex)) {
      setPlaying(loc.queueIndex);
      push(true);
      return;
    }
    push();
  });
  mpv.observe('pause', (p) => {
    if (!loaded) return;
    const next = p ? PLAYER_STATUS.PAUSED : PLAYER_STATUS.PLAYING;
    if (next !== status) {
      status = next;
      push(true);
    }
  });

  mpv.on('unavailable', () => {
    loading = false;
    seeking = false;
    coreIdle = false;
    pushWaiting();
  });

  mpv.observe('core-idle', (v) => {
    coreIdle = !!v;
    pushWaiting();
  });
  mpv.observe('seeking', (v) => {
    seeking = !!v;
    pushWaiting();
  });

  queue.on('changed', ({ itemsChanged, replaced }) => {
    // A replace is always followed by an explicit play(); re-planning it would race that load.
    if (!itemsChanged || replaced) return;
    if (!resolving) {
      replan();
      return;
    }
    // Indexes may have shifted under the running file check: start it over.
    const idx = queue.getCurrentIndex();
    if (idx < 0) stop();
    else loadAt(idx, { relStart: keyOf(idx) === playingKey ? positionSec : 0, userInitiated: false, paused: holdPause });
  });

  // ---- public API
  async function play(queueIndex) {
    if (queueIndex != null) return loadAt(queueIndex);
    if (resolving) return setHold(false);
    if (loaded) {
      await mpv.setProperty('pause', false);
      return;
    }
    const idx = queue.getCurrentIndex();
    if (idx >= 0) return loadAt(idx, { relStart: positionSec });
    if (queue.length()) return loadAt(0);
  }

  // Pause / resume pressed before mpv has the file: applied when it is loaded.
  function setHold(paused) {
    holdPause = paused;
    status = paused ? PLAYER_STATUS.PAUSED : PLAYER_STATUS.PLAYING;
    push(true);
  }

  async function pause() {
    if (resolving) return setHold(true);
    if (loaded) await mpv.setProperty('pause', true);
  }

  async function toggle() {
    if (status === PLAYER_STATUS.PLAYING) return pause();
    return play();
  }

  async function stop() {
    generation++;
    try {
      await mpv.command(['stop']);
    } catch {
      // ignore
    }
    entries.clear();
    prefetchEntryId = null;
    stopState();
  }

  async function next() {
    const idx = queue.getCurrentIndex();
    const nx = queue.nextIndex(idx, { userInitiated: true });
    if (nx == null) return stop();
    return loadAt(nx);
  }

  async function prev() {
    const idx = queue.getCurrentIndex();
    if (loaded && positionSec > PREV_RESTART_THRESHOLD_SEC) return seek(0);
    const pv = queue.prevIndex(idx);
    if (pv == null) return seek(0);
    return loadAt(pv);
  }

  // Latest-wins: while one seek runs, later requests only replace the pending target,
  // so rapid clicks on the bar never queue up a chain of seeks.
  let seekRunning = false;
  let seekTarget = null;
  async function seek(rel) {
    seekTarget = rel;
    if (seekRunning) return;
    seekRunning = true;
    try {
      while (seekTarget != null) {
        const next = seekTarget;
        seekTarget = null;
        await seekNow(next);
      }
    } finally {
      seekRunning = false;
      seekTarget = null;
    }
  }

  async function seekNow(rel) {
    const idx = queue.getCurrentIndex();
    if (!loaded) {
      positionSec = Math.max(0, rel);
      push(true);
      return;
    }
    if (loading) {
      // mpv rejects a seek before the file is open: load again from the new position.
      await loadAt(idx, { relStart: rel, userInitiated: false, paused: status === PLAYER_STATUS.PAUSED });
      return;
    }
    const it = itemFor(idx);
    if (!it || it.missing) return;
    const dur = it.durationSec ?? Infinity;
    const abs = it.startSec + Math.min(Math.max(0, rel), Math.max(0, dur - SEEK_END_MARGIN_SEC));
    const e = currentEntry();
    if (e && abs >= e.startSec && (e.endSec == null || abs < e.endSec)) {
      await mpv.command(['seek', abs, 'absolute+exact']);
    } else {
      await loadAt(idx, { relStart: rel });
    }
  }

  async function applyVolume(v) {
    volume = Math.max(0, Math.min(100, Math.round(v)));
    try {
      await mpv.setProperty('volume', volume);
    } catch {
      // mpv may not be up yet; applied on start
    }
    push(true);
  }

  async function setMute(b) {
    muted = !!b;
    settings.set(SETTING.PLAYER_MUTED, muted);
    try {
      await mpv.setProperty('mute', muted);
    } catch {
      // ignore
    }
    push(true);
  }

  async function onEngineStarted() {
    await mpv.setProperty('volume', volume).catch(() => {});
    await mpv.setProperty('mute', muted).catch(() => {});
    if (loaded) {
      // mpv restarted mid-playback: resume paused at the current position.
      loaded = false;
      loading = false;
      status = PLAYER_STATUS.PAUSED;
      push(true);
    }
  }

  async function persistOnQuit() {
    settings.set(SETTING.PLAYER_POSITION_SEC, positionSec);
    settings.set(SETTING.PLAYER_VOLUME, volume);
    settings.set(SETTING.PLAYER_MUTED, muted);
  }

  return {
    on: (e, cb) => ev.on(e, cb),
    play, pause, toggle, stop, next, prev, seek,
    applyVolume, setMute, getState, push,
    getVolume: () => volume,
    onEngineStarted, persistOnQuit,
    // The current track's library was removed: move on to the next playable track (design §5.2a).
    async onLibraryGone(libraryId) {
      const idx = queue.getCurrentIndex();
      const it = itemFor(idx);
      if ((!loaded && !resolving) || (it && !it.missing && it.libraryId !== libraryId)) return;
      await stop();
      const nx = queue.nextIndex(idx, { userInitiated: true });
      if (nx != null && nx !== idx) await loadAt(nx, { userInitiated: false });
    },
  };
}
