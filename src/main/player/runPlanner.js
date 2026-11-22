import { RUN_BOUNDARY_EPSILON_SEC } from '../../shared/constants/index.js';

// Pure planning of mpv entries ("runs") for gapless CUE playback (design §5.6).
// PlayItem = { queueIndex, absPath, fileKey, startSec, endSec|null, durationSec, isCue }

export function isAdjacent(a, b) {
  return (
    a.fileKey === b.fileKey &&
    a.isCue &&
    b.isCue &&
    a.endSec != null &&
    Math.abs(b.startSec - a.endSec) <= RUN_BOUNDARY_EPSILON_SEC
  );
}

/**
 * Merge consecutive adjacent CUE items (in play order) into one mpv entry.
 * @param {PlayItem[]} order items in play order, starting with the item to play first
 * @param {{repeatOne?: boolean}} opts
 */
export function planRun(order, { repeatOne = false } = {}) {
  if (!order.length) return null;
  const items = [order[0]];
  if (!repeatOne) {
    for (let i = 1; i < order.length; i++) {
      if (!isAdjacent(items[items.length - 1], order[i])) break;
      // Never loop back into the run (e.g. repeat-all on a one-file queue).
      if (items.some((x) => x.queueIndex === order[i].queueIndex)) break;
      items.push(order[i]);
    }
  }
  const last = items[items.length - 1];
  return {
    path: items[0].absPath,
    fileKey: items[0].fileKey,
    startSec: items[0].startSec,
    endSec: last.endSec,
    items: items.map((x) => ({ queueIndex: x.queueIndex, startSec: x.startSec, endSec: x.endSec, durationSec: x.durationSec })),
  };
}

// Which item of the entry is playing at absolute file time t.
export function locate(entry, t) {
  let idx = 0;
  for (let i = 0; i < entry.items.length; i++) {
    if (t + RUN_BOUNDARY_EPSILON_SEC >= entry.items[i].startSec) idx = i;
  }
  const it = entry.items[idx];
  return { itemIndexInRun: idx, queueIndex: it.queueIndex, relSec: Math.max(0, t - it.startSec) };
}
