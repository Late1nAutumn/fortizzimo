import { describe, it, expect, vi } from 'vitest';
import { planRun, locate, isAdjacent } from '../../src/main/player/runPlanner.js';
import { createQueueService } from '../../src/main/player/queueService.js';
import { createVolumeMemoryService } from '../../src/main/audio/volumeMemoryService.js';
import { REPEAT_MODE, VOLUME_CONTEXT_DEBOUNCE_MS, VOLUME_PERSIST_DEBOUNCE_MS } from '../../src/shared/constants/index.js';

const item = (q, file, s, e, cue = true) => ({ queueIndex: q, absPath: file, fileKey: file, startSec: s, endSec: e, durationSec: (e ?? 300) - s, isCue: cue });

describe('runPlanner', () => {
  it('merges adjacent CUE tracks of the same file', () => {
    const run = planRun([item(2, 'f', 60, 120), item(3, 'f', 120, 200), item(4, 'f', 200, null), item(5, 'g', 0, 50)]);
    expect(run.items.map((x) => x.queueIndex)).toEqual([2, 3, 4]);
    expect(run.startSec).toBe(60);
    expect(run.endSec).toBeNull();
    expect(locate(run, 119.9).queueIndex).toBe(2);
    expect(locate(run, 120.0).queueIndex).toBe(3);
    expect(locate(run, 150).relSec).toBeCloseTo(30);
  });

  it('does not merge across files, gaps, non-CUE tracks or repeat-one', () => {
    expect(isAdjacent(item(1, 'f', 0, 60), item(2, 'g', 60, 90))).toBe(false);
    expect(isAdjacent(item(1, 'f', 0, 60), item(2, 'f', 70, 90))).toBe(false);
    expect(isAdjacent(item(1, 'f', 0, 60, false), item(2, 'f', 60, 90))).toBe(false);
    expect(planRun([item(1, 'f', 0, 60), item(2, 'f', 60, 90)], { repeatOne: true }).items).toHaveLength(1);
  });
});

describe('queueService', () => {
  const rows = (n) => Array.from({ length: n }, (_, i) => ({ library_id: 1, rel_key: `t${i}`, sub_index: 0 }));
  it('handles insertNext, remove and move around the current index', () => {
    const q = createQueueService({});
    q.replace(rows(5), 2);
    q.insertNext([{ library_id: 1, rel_key: 'x', sub_index: 0 }]);
    expect(q.item(3).rel_key).toBe('x');
    q.remove([0]);
    expect(q.getCurrentIndex()).toBe(1);
    q.move(1, 4);
    expect(q.getCurrentIndex()).toBe(4);
    expect(q.item(4).rel_key).toBe('t2');
  });

  it('computes next/prev with repeat modes and shuffle order', () => {
    const q = createQueueService({});
    q.replace(rows(3), 0);
    expect(q.nextIndex(2)).toBeNull();
    q.setRepeat(REPEAT_MODE.ALL);
    expect(q.nextIndex(2)).toBe(0);
    q.setRepeat(REPEAT_MODE.ONE);
    expect(q.nextIndex(1)).toBe(1);
    expect(q.nextIndex(1, { userInitiated: true })).toBe(2);
    q.setRepeat(REPEAT_MODE.OFF);
    q.setShuffle(true);
    const seen = new Set([0]);
    let cur = 0;
    for (let i = 0; i < 2; i++) {
      cur = q.nextIndex(cur);
      seen.add(cur);
    }
    expect(seen.size).toBe(3);
  });
});

describe('volumeMemoryService (AC-18)', () => {
  it('restores the remembered app volume per device + system volume', () => {
    vi.useFakeTimers();
    const store = new Map();
    const repo = {
      find: (d, s) => (store.has(`${d}|${s}`) ? { app_volume: store.get(`${d}|${s}`) } : null),
      upsert: (d, s, v) => store.set(`${d}|${s}`, v),
    };
    let applied = null;
    const settings = { set: () => {} };
    const svc = createVolumeMemoryService({ repo, settings, applyVolume: (v) => (applied = v), timers: globalThis });
    svc.initContext({ deviceId: 'A', sysPct: 50 });
    svc.onUserVolumeChange(30);
    vi.advanceTimersByTime(VOLUME_PERSIST_DEBOUNCE_MS + 1);
    svc.onContextChange({ deviceId: 'A', sysPct: 80 });
    vi.advanceTimersByTime(VOLUME_CONTEXT_DEBOUNCE_MS + 1);
    expect(applied).toBe(30); // no record for (A,80): unchanged
    svc.onUserVolumeChange(10);
    vi.advanceTimersByTime(VOLUME_PERSIST_DEBOUNCE_MS + 1);
    svc.onContextChange({ deviceId: 'A', sysPct: 50 });
    vi.advanceTimersByTime(VOLUME_CONTEXT_DEBOUNCE_MS + 1);
    expect(applied).toBe(30);
    expect(store.get('A|80')).toBe(10);
    // Intermediate slider positions inside the debounce window do not trigger restores.
    svc.onContextChange({ deviceId: 'A', sysPct: 80 });
    svc.onContextChange({ deviceId: 'A', sysPct: 50 });
    vi.advanceTimersByTime(VOLUME_CONTEXT_DEBOUNCE_MS + 1);
    expect(applied).toBe(30);
    vi.useRealTimers();
  });
});
