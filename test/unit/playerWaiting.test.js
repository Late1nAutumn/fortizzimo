import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import { createPlayerService } from '../../src/main/player/playerService.js';
import { createQueueService } from '../../src/main/player/queueService.js';
import { PLAYER_STATUS, RESOLVE_STOP_OLD_MS, END_FILE_GRACE_MS } from '../../src/shared/constants/index.js';

const flush = () => vi.advanceTimersByTimeAsync(0);

function setup(n = 3) {
  const mpvEv = new EventEmitter();
  const props = {};
  const commands = [];
  let nextId = 1;
  const mpv = {
    on: (e, cb) => mpvEv.on(e, cb),
    observe: (name, cb) => (props[name] = cb),
    command: async (c) => {
      commands.push(c);
      return c[0] === 'loadfile' ? { playlist_entry_id: nextId++ } : null;
    },
    setProperty: async (name, value) => void commands.push(['set', name, value]),
    getProperty: async () => [],
  };
  const settings = { get: (_k, d) => d, set: () => {} };
  const queue = createQueueService({ queueRepo: { load: () => [], replaceAll: () => {}, save: () => {} }, settings });
  const player = createPlayerService({
    mpv, queue, settings,
    browseRepo: {
      trackByRef: ({ relKey }) => ({ id: relKey, library_id: 1, rel_key: relKey, rel_path: relKey, sub_index: 0, duration_sec: 100, title: relKey }),
    },
    libraryService: { resolveTrackPath: (_l, p) => `X:\\${p}`, isOnline: () => true },
    log: { warn() {}, error() {}, info() {} }, toast: () => {}, coverDataUrl: () => null,
  });
  queue.replace(Array.from({ length: n }, (_, i) => ({ library_id: 1, rel_key: `t${i}`, sub_index: 0 })), 0);
  const event = (event, extra = {}) => mpvEv.emit('event', { event, ...extra });
  const loads = () => commands.filter((c) => c[0] === 'loadfile' && c[2] === 'replace');
  const sound = (id) => {
    event('start-file', { playlist_entry_id: id });
    event('playback-restart');
    props['core-idle'](false);
  };
  return { player, queue, props, commands, event, loads, sound };
}

describe('waiting for the drive', () => {
  let release;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(fs, 'access').mockImplementation(() => new Promise((r) => (release = r)));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('shows the new track at once and waits until mpv has sound', async () => {
    const t = setup();
    t.player.play(1);
    expect(t.player.getState()).toMatchObject({ status: PLAYER_STATUS.PLAYING, currentIndex: 1, waiting: true });
    expect(t.loads()).toHaveLength(0);
    release();
    await flush();
    expect(t.loads()).toHaveLength(1);
    expect(t.player.getState().waiting).toBe(true);
    t.sound(1);
    expect(t.player.getState().waiting).toBe(false);
  });

  it('silences the old track only when the check is slow', async () => {
    const t = setup();
    t.player.play(1);
    await vi.advanceTimersByTimeAsync(RESOLVE_STOP_OLD_MS - 1);
    expect(t.commands).not.toContainEqual(['stop']);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.commands).toContainEqual(['stop']);
  });

  it('applies pause and seek made before the file is found', async () => {
    const t = setup();
    t.player.play(0);
    await t.player.toggle();
    await t.player.seek(40);
    expect(t.player.getState()).toMatchObject({ status: PLAYER_STATUS.PAUSED, positionSec: 40 });
    release();
    await flush();
    expect(t.commands).toContainEqual(['set', 'pause', true]);
    expect(t.loads()[0][4]).toContain('start=40.000000');
    expect(t.player.getState().status).toBe(PLAYER_STATUS.PAUSED);
  });

  it('follows the track when the queue shifts during the check', async () => {
    const t = setup();
    t.player.play(1);
    t.queue.remove([0]);
    release();
    await flush();
    expect(t.loads()).toHaveLength(1);
    expect(t.loads()[0][1]).toContain('t1');
    expect(t.player.getState().currentIndex).toBe(0);
  });

  it('stop during the check loads nothing', async () => {
    const t = setup();
    t.player.play(1);
    await t.player.stop();
    release();
    await flush();
    expect(t.loads()).toHaveLength(0);
    expect(t.player.getState()).toMatchObject({ status: PLAYER_STATUS.STOPPED, waiting: false });
  });

  it('reports stalls and paused seeks, but not a plain pause or the end of the queue', async () => {
    const t = setup(1);
    t.player.play(0);
    release();
    await flush();
    t.sound(1);
    t.props['core-idle'](true);
    expect(t.player.getState().waiting).toBe(true);
    t.props.pause(true);
    expect(t.player.getState().waiting).toBe(false);
    t.props.seeking(true);
    expect(t.player.getState().waiting).toBe(true);
    t.props.seeking(false);
    t.props.pause(false);
    t.event('end-file', { playlist_entry_id: 1, reason: 'eof' });
    expect(t.player.getState().waiting).toBe(false);
    await vi.advanceTimersByTimeAsync(END_FILE_GRACE_MS);
    expect(t.player.getState()).toMatchObject({ status: PLAYER_STATUS.STOPPED, waiting: false });
  });
});
