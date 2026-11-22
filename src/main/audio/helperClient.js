import { spawn } from 'node:child_process';
import fs from 'node:fs';
import readline from 'node:readline';
import { EventEmitter } from 'node:events';
import { ERR, HELPER_RESTART_MAX, HELPER_RESTART_BASE_MS, HELPER_CALL_TIMEOUT_MS } from '../../shared/constants/index.js';
import { AppError } from '../errors.js';

// JSON Lines RPC client for FortizzimoHelper.exe (design §3.5).
export function createHelperClient(exePath, log) {
  const ev = new EventEmitter();
  let proc = null;
  let nextId = 1;
  let restarts = 0;
  let stopped = false;
  const pending = new Map();

  function failAll(msg) {
    for (const [, p] of pending) p.reject(new AppError(ERR.HELPER_UNAVAILABLE, msg));
    pending.clear();
  }

  function start() {
    if (!fs.existsSync(exePath)) {
      log.warn(`helper not found: ${exePath}`);
      return false;
    }
    proc = spawn(exePath, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const rl = readline.createInterface({ input: proc.stdout });
    rl.on('line', (line) => {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return;
      }
      if (msg.event) {
        ev.emit(msg.event, msg.data);
        return;
      }
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new AppError(ERR.HELPER_UNAVAILABLE, msg.error));
      else p.resolve(msg.result);
    });
    proc.stderr.on('data', (d) => log.warn(`helper stderr: ${d}`));
    proc.on('exit', (code) => {
      proc = null;
      failAll('Helper exited');
      if (stopped) return;
      log.warn(`helper exited with ${code}`);
      if (restarts < HELPER_RESTART_MAX) {
        const delay = HELPER_RESTART_BASE_MS * 2 ** restarts++;
        setTimeout(() => {
          if (start()) ev.emit('restarted');
        }, delay);
      } else {
        ev.emit('unavailable');
      }
    });
    proc.on('error', (e) => log.error(`helper spawn error: ${e.message}`));
    return true;
  }

  function call(method, params = {}) {
    if (!proc) return Promise.reject(new AppError(ERR.HELPER_UNAVAILABLE, 'Helper is not running'));
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new AppError(ERR.HELPER_UNAVAILABLE, `Helper call timed out: ${method}`));
      }, HELPER_CALL_TIMEOUT_MS);
      pending.set(id, { resolve, reject, timer });
      proc.stdin.write(JSON.stringify({ id, method, params }) + '\n');
    });
  }

  return {
    start,
    call,
    on: (e, cb) => ev.on(e, cb),
    isAvailable: () => proc != null,
    stop() {
      stopped = true;
      try {
        proc?.stdin.end();
      } catch {
        // ignore
      }
    },
  };
}
