// Scanner utilityProcess entry (design §3.2). Opens its own DB connection.
import { openDb } from '../main/db/connection.js';
import { runScan } from './scanCore.js';

let cancelled = false;
let running = false;

function send(msg) {
  process.parentPort.postMessage(msg);
}

process.parentPort.on('message', async (e) => {
  const msg = e.data;
  if (msg.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (msg.type !== 'start' || running) return;
  running = true;
  let db;
  try {
    db = openDb(msg.dbFile, { runMigrations: false });
    const summary = await runScan({
      db,
      dataDir: msg.dataDir,
      mpvConsolePath: msg.mpvConsolePath,
      libraries: msg.libraries,
      mode: msg.mode,
      onlyDirs: msg.onlyDirs || null,
      onProgress: (p) => send({ type: 'progress', ...p }),
      onLog: (level, m) => send({ type: 'log', level, msg: m }),
      isCancelled: () => cancelled,
    });
    send({ type: 'finished', summary, cancelled });
  } catch (err) {
    send({ type: 'fatal', message: String(err && err.stack ? err.stack : err) });
  } finally {
    try {
      db?.close();
    } catch {
      // ignore
    }
    process.exit(0);
  }
});
