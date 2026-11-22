import { utilityProcess } from 'electron';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { ERR, SCAN_MODE, SCAN_STATUS } from '../../shared/constants/index.js';
import { AppError } from '../errors.js';

// Starts/cancels the scanner utilityProcess and forwards progress (design §3.1 scanController).
export function createScanController({ scannerEntry, paths, vendor, libraryRepo, libraryService, scanRepo, log, scanLog }) {
  const ev = new EventEmitter();
  let child = null;
  let state = null; // { libraryIds, progress }
  let shuttingDown = false;

  function start({ libraryIds = null, mode = SCAN_MODE.INCREMENTAL, onlyDirs = null } = {}) {
    if (child) throw new AppError(ERR.SCAN_RUNNING, 'A scan is already running');
    const libs = libraryRepo.list().filter((l) => !libraryIds || libraryIds.includes(l.id));
    const online = [];
    const skipped = [];
    for (const l of libs) {
      if (libraryService.isOnline(l.id)) online.push({ id: l.id, root: libraryService.resolveRoot(l) });
      else skipped.push(l.id);
    }
    if (!online.length) {
      throw new AppError(ERR.LIBRARY_OFFLINE, skipped.length ? 'The selected libraries are offline' : 'No library to scan');
    }
    const proc = utilityProcess.fork(scannerEntry, [], { serviceName: 'Fortizzimo Scanner', stdio: 'pipe' });
    child = proc;
    proc.stdout?.on('data', (d) => scanLog.info(String(d).trim()));
    proc.stderr?.on('data', (d) => scanLog.warn(String(d).trim()));
    state = { libraryIds: online.map((l) => l.id), skipped, progress: null, startedAt: Date.now() };
    let finished = false;
    proc.on('message', (msg) => {
      if (msg.type === 'progress') {
        state.progress = msg;
        ev.emit('progress', msg);
      } else if (msg.type === 'log') {
        scanLog[msg.level === 'warn' ? 'warn' : 'info'](msg.msg);
      } else if (msg.type === 'finished' || msg.type === 'fatal') {
        finished = true;
        // The scan is over: allow a new one even before the process has fully exited.
        if (child === proc) child = null;
        if (msg.type === 'fatal') scanLog.error(`scanner fatal: ${msg.message}`);
        done(msg.type === 'fatal' ? { status: SCAN_STATUS.FAILED, summary: [], message: msg.message } : {
          status: msg.cancelled ? SCAN_STATUS.CANCELLED : SCAN_STATUS.DONE,
          summary: msg.summary,
        });
      }
    });
    proc.on('exit', (code) => {
      if (child === proc) child = null;
      if (shuttingDown) return;
      if (!finished) {
        scanRepo.markRunningAsFailed();
        scanLog.error(`scanner exited unexpectedly (${code})`);
        done({ status: SCAN_STATUS.FAILED, summary: [], message: 'Scan stopped unexpectedly. See logs.' });
      }
    });
    proc.postMessage({
      type: 'start',
      dbFile: paths.dbFile,
      dataDir: paths.dataDir,
      mpvConsolePath: fs.existsSync(vendor.mpvCom) ? vendor.mpvCom : null,
      libraries: online,
      mode,
      onlyDirs,
    });
    log.info(`scan started libs=${online.map((l) => l.id).join(',')} mode=${mode}`);
    return { libraryIds: state.libraryIds, skipped };
  }

  function done(result) {
    const libraryIds = state?.libraryIds || [];
    state = null;
    const totals = result.summary.reduce(
      (a, s) => ({ added: a.added + s.added, modified: a.modified + s.modified, removed: a.removed + s.removed, errorCount: a.errorCount + s.errorCount }),
      { added: 0, modified: 0, removed: 0, errorCount: 0 },
    );
    ev.emit('finished', { status: result.status, message: result.message || null, libraryIds, ...totals });
  }

  function cancel() {
    if (child) child.postMessage({ type: 'cancel' });
  }

  function shutdown() {
    shuttingDown = true;
    cancel();
  }

  function waitIdle(timeoutMs) {
    if (!child) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setTimeout(resolve, timeoutMs);
      ev.once('finished', () => {
        clearTimeout(t);
        resolve();
      });
    });
  }

  return {
    on: (e, cb) => ev.on(e, cb),
    start,
    cancel,
    shutdown,
    waitIdle,
    isRunning: () => child != null,
    getState: () => (state ? { running: true, ...state } : { running: false }),
  };
}
