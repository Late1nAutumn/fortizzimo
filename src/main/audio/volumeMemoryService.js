import { EventEmitter } from 'node:events';
import { SETTING, VOLUME_CONTEXT_DEBOUNCE_MS, VOLUME_PERSIST_DEBOUNCE_MS } from '../../shared/constants/index.js';

/**
 * FR-92: remember the in-app volume per (output device, system volume %) and restore it
 * when that context comes back. Only user changes are written (design §5.10).
 * Dependencies are injected so the algorithm is unit-testable.
 */
export function createVolumeMemoryService({ repo, settings, applyVolume, now = () => Date.now(), timers = globalThis }) {
  const ev = new EventEmitter();
  let ctx = null; // {deviceId, deviceName, sysPct}
  let pendingCtx = null;
  let ctxTimer = null;
  let persistTimer = null;

  function sameCtx(a, b) {
    return a && b && a.deviceId === b.deviceId && a.sysPct === b.sysPct;
  }

  function commitContext(newCtx) {
    if (sameCtx(ctx, newCtx)) return;
    ctx = newCtx;
    if (!ctx?.deviceId || ctx.sysPct == null) return;
    const rec = repo.find(ctx.deviceId, ctx.sysPct);
    if (rec) {
      applyVolume(rec.app_volume);
      ev.emit('restored', { volume: rec.app_volume, deviceName: ctx.deviceName, systemVolume: ctx.sysPct });
    }
  }

  return {
    on: (e, cb) => ev.on(e, cb),
    getContext: () => ctx,
    // Initial context at startup: restore immediately, no debounce.
    initContext(newCtx) {
      ctx = null;
      commitContext(newCtx);
    },
    onContextChange(newCtx) {
      pendingCtx = newCtx;
      timers.clearTimeout(ctxTimer);
      ctxTimer = timers.setTimeout(() => commitContext(pendingCtx), VOLUME_CONTEXT_DEBOUNCE_MS);
    },
    onUserVolumeChange(v) {
      applyVolume(v);
      const c = ctx;
      timers.clearTimeout(persistTimer);
      persistTimer = timers.setTimeout(() => {
        settings.set(SETTING.PLAYER_VOLUME, v);
        if (c?.deviceId && c.sysPct != null) repo.upsert(c.deviceId, c.sysPct, v);
      }, VOLUME_PERSIST_DEBOUNCE_MS);
      void now;
    },
  };
}
