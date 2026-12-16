// Check an arbitrary folder against docs/library-standard.md without touching the user's library:
// scan it into a throw-away database, then run the Health check. Used by the CLI entries.
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from '../main/db/connection.js';
import { runScan } from '../scanner/scanCore.js';
import { loadHealthData } from '../main/db/repos/healthRepo.js';
import { toRelKey } from '../shared/pathUtil.js';
import { SCAN_MODE, HEALTH_EXPORT_FORMAT, DB_FILE_NAME } from '../shared/constants/index.js';
import { runHealthCheck, healthReportMarkdown } from './healthCheck.js';

export const CHECK_ARG = '--check';
const USAGE = 'usage: --check <folder> [--out <file>] [--format json|md]';

// null when the command line does not ask for a check.
export function parseCheckArgs(argv) {
  const i = argv.indexOf(CHECK_ARG);
  if (i < 0) return null;
  const val = (name) => {
    const j = argv.indexOf(name);
    return j >= 0 ? argv[j + 1] ?? null : null;
  };
  const out = val('--out');
  const format = val('--format') || (out && /\.md$/i.test(out) ? HEALTH_EXPORT_FORMAT.MARKDOWN : HEALTH_EXPORT_FORMAT.JSON);
  return { root: argv[i + 1] && !argv[i + 1].startsWith('--') ? path.resolve(argv[i + 1]) : null, out, format };
}

/**
 * @param {{root: string, workDir: string, mpvConsolePath?: string|null, onProgress?: (p:object)=>void}} o
 * workDir must be an empty scratch directory; the caller removes it.
 */
export async function checkFolder({ root, workDir, mpvConsolePath = null, onProgress }) {
  fs.mkdirSync(workDir, { recursive: true });
  const db = openDb(path.join(workDir, DB_FILE_NAME));
  try {
    const vol = root.slice(2);
    const id = Number(
      db
        .prepare(`INSERT INTO libraries (name, root_mode, root_path, vol_rel_path, vol_rel_key, created_at) VALUES (?, 'absolute', ?, ?, ?, ?)`)
        .run(path.basename(root) || root, root, vol, toRelKey(vol), Date.now()).lastInsertRowid,
    );
    await runScan({ db, dataDir: workDir, mpvConsolePath, libraries: [{ id, root }], mode: SCAN_MODE.FULL, onProgress });
    return runHealthCheck(loadHealthData(db, id, root));
  } finally {
    db.close();
  }
}

export function formatReport(report, format) {
  return format === HEALTH_EXPORT_FORMAT.MARKDOWN ? healthReportMarkdown(report) : JSON.stringify(report, null, 2);
}

/**
 * Run a check from parsed arguments; writes the report to args.out or through `print`.
 * Returns the process exit code: 0 ok, 1 failed, 2 bad arguments.
 */
export async function runCheckCli(args, { workDir, mpvConsolePath = null, print = (s) => process.stdout.write(s + '\n') }) {
  const fail = (message, code) => {
    if (args.out) fs.writeFileSync(args.out, JSON.stringify({ error: message }, null, 2));
    else print(message);
    return code;
  };
  if (!args.root || !fs.existsSync(args.root) || !fs.statSync(args.root).isDirectory()) return fail(`Folder not found. ${USAGE}`, 2);
  try {
    const report = await checkFolder({ root: args.root, workDir, mpvConsolePath });
    const text = formatReport(report, args.format);
    if (args.out) fs.writeFileSync(args.out, text);
    else print(text);
    return 0;
  } catch (e) {
    return fail(String(e.stack || e.message || e), 1);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
