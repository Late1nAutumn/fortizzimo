import { ipcMain } from 'electron';
import { ERR } from '../../shared/constants/index.js';
import { INVOKE_CHANNELS } from '../../shared/channels.js';

// Wrap each handler: call -> {ok, data} | {ok:false, error:{code, message}} (design §5.13).
export function registerIpc(handlers, log) {
  for (const ch of INVOKE_CHANNELS) {
    const fn = handlers[ch];
    if (!fn) continue;
    ipcMain.handle(ch, async (_e, payload) => {
      try {
        const data = await fn(payload || {});
        return { ok: true, data: data ?? null };
      } catch (err) {
        const code = err?.code && String(err.code).startsWith('ERR_') ? err.code : ERR.INTERNAL;
        if (code === ERR.INTERNAL) log.error(`ipc ${ch} failed: ${err?.stack || err}`);
        return { ok: false, error: { code, message: err?.message || String(err) } };
      }
    });
  }
}
