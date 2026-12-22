import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import {
  ERR,
  MPV_PIPE_PREFIX,
  MPV_CONNECT_TIMEOUT_MS,
  MPV_RESTART_MAX_PER_MINUTE,
  MPV_READAHEAD_SECS,
  MPV_CACHE_FORWARD_BYTES,
  MPV_CACHE_BACK_BYTES,
} from '../../shared/constants/index.js';
import { AppError } from '../errors.js';

const CONNECT_RETRY_MS = 50;
const MINUTE_MS = 60000;

const MPV_ARGS = Object.freeze([
  '--idle=yes', '--no-config', '--no-terminal', '--vid=no', '--audio-display=no', '--audio-file-auto=no',
  '--cover-art-auto=no', '--sub-auto=no', '--load-scripts=no', '--osc=no', '--ytdl=no', '--hr-seek=yes',
  '--gapless-audio=weak', '--prefetch-playlist=yes', '--keep-open=no', '--cache=yes',
  `--demuxer-readahead-secs=${MPV_READAHEAD_SECS}`, `--demuxer-max-bytes=${MPV_CACHE_FORWARD_BYTES}`,
  `--demuxer-max-back-bytes=${MPV_CACHE_BACK_BYTES}`, '--demuxer-seekable-cache=yes',
  '--volume-max=100', '--save-position-on-quit=no', '--resume-playback=no', '--force-window=no', '--input-default-bindings=no',
]);

// mpv subprocess + JSON IPC over a named pipe (design §3.1 mpvClient).
export function createMpvClient(exePath, log) {
  const ev = new EventEmitter();
  let proc = null;
  let sock = null;
  let buf = '';
  let reqId = 1;
  const pending = new Map();
  const observers = new Map();
  let observeId = 1;
  let restartTimes = [];
  let quitting = false;
  const pipe = MPV_PIPE_PREFIX + process.pid;

  function onData(chunk) {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.request_id != null && pending.has(msg.request_id)) {
        const p = pending.get(msg.request_id);
        pending.delete(msg.request_id);
        if (msg.error === 'success') p.resolve(msg.data);
        else p.reject(new Error(`mpv: ${msg.error}`));
      } else if (msg.event === 'property-change') {
        const cb = observers.get(msg.id);
        if (cb) cb(msg.data, msg.name);
      } else if (msg.event === 'log-message') {
        log.warn(`mpv[${msg.prefix}] ${String(msg.text).trim()}`);
      } else if (msg.event) {
        ev.emit('event', msg);
      }
    }
  }

  function connect() {
    const deadline = Date.now() + MPV_CONNECT_TIMEOUT_MS;
    return new Promise((resolve, reject) => {
      const attempt = () => {
        const s = net.connect(pipe);
        s.once('connect', () => resolve(s));
        s.once('error', () => {
          s.destroy();
          if (Date.now() > deadline) reject(new Error('mpv IPC connect timeout'));
          else setTimeout(attempt, CONNECT_RETRY_MS);
        });
      };
      attempt();
    });
  }

  async function start() {
    if (!fs.existsSync(exePath)) throw new AppError(ERR.MPV_UNAVAILABLE, `mpv not found: ${exePath}`);
    proc = spawn(exePath, [...MPV_ARGS, `--input-ipc-server=${pipe}`], { windowsHide: true, stdio: 'ignore' });
    proc.on('exit', (code) => {
      proc = null;
      sock?.destroy();
      sock = null;
      for (const [, p] of pending) p.reject(new AppError(ERR.MPV_UNAVAILABLE, 'mpv exited'));
      pending.clear();
      if (quitting) return;
      log.warn(`mpv exited (${code})`);
      const now = Date.now();
      restartTimes = restartTimes.filter((t) => now - t < MINUTE_MS);
      if (restartTimes.length < MPV_RESTART_MAX_PER_MINUTE) {
        restartTimes.push(now);
        start()
          .then(() => ev.emit('restarted'))
          .catch((e) => log.error(`mpv restart failed: ${e.message}`));
      } else {
        ev.emit('unavailable');
      }
    });
    sock = await connect();
    sock.setEncoding('utf8');
    sock.on('data', onData);
    sock.on('error', (e) => log.warn(`mpv socket: ${e.message}`));
    // Re-register observers after a restart.
    for (const [id] of observers) {
      const name = observerNames.get(id);
      command(['observe_property', id, name]).catch(() => {});
    }
    await command(['request_log_messages', 'warn']).catch(() => {});
  }

  function command(args) {
    if (!sock) return Promise.reject(new AppError(ERR.MPV_UNAVAILABLE, 'mpv is not running'));
    const id = reqId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      sock.write(JSON.stringify({ command: args, request_id: id }) + '\n');
    });
  }

  const observerNames = new Map();
  function observe(name, cb) {
    const id = observeId++;
    observers.set(id, cb);
    observerNames.set(id, name);
    if (sock) command(['observe_property', id, name]).catch(() => {});
    return id;
  }

  return {
    start,
    command,
    setProperty: (name, value) => command(['set_property', name, value]),
    getProperty: (name) => command(['get_property', name]),
    observe,
    on: (e, cb) => ev.on(e, cb),
    isRunning: () => sock != null,
    async quit() {
      quitting = true;
      try {
        await Promise.race([command(['quit']), new Promise((r) => setTimeout(r, 1000))]);
      } catch {
        // ignore
      }
      proc?.kill();
    },
  };
}
