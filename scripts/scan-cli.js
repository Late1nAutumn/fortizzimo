// Dev tool: scan a folder into a scratch DB without the UI.
// Usage: npm run scan:cli -- <dataDir> <libraryRoot> [excludeRel ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/main/db/connection.js';
import { runScan } from '../src/scanner/scanCore.js';
import { toRelKey } from '../src/shared/pathUtil.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const [dataDir, root, ...excludes] = process.argv.slice(2);
if (!dataDir || !root) {
  console.error('usage: scan-cli <dataDir> <libraryRoot> [excludeRel ...]');
  process.exit(2);
}
fs.mkdirSync(dataDir, { recursive: true });
const db = openDb(path.join(dataDir, 'library.db'));
let lib = db.prepare('SELECT id FROM libraries WHERE root_path = ?').get(root);
if (!lib) {
  const id = db
    .prepare(
      `INSERT INTO libraries (name, root_mode, root_path, vol_rel_path, vol_rel_key, created_at) VALUES (?, 'absolute', ?, ?, ?, ?)`,
    )
    .run(path.basename(root), root, root.slice(2), toRelKey(root.slice(2)), Date.now()).lastInsertRowid;
  lib = { id };
  for (const ex of excludes) {
    db.prepare('INSERT INTO library_exclusions (library_id, rel_key, rel_path) VALUES (?,?,?)').run(id, toRelKey(ex), ex);
  }
}
const mpvConsolePath = path.join(here, '..', 'vendor', 'mpv', 'mpv.com');
let last = '';
const summary = await runScan({
  db,
  dataDir,
  mpvConsolePath: fs.existsSync(mpvConsolePath) ? mpvConsolePath : null,
  libraries: [{ id: lib.id, root }],
  mode: process.env.SCAN_MODE || 'incremental',
  onProgress: (p) => {
    const line = `${p.phase} ${p.done}/${p.total}`;
    if (line !== last && (p.done % 200 === 0 || p.phase !== 'parse')) {
      last = line;
      console.log(line, p.currentDir || '');
    }
  },
  onLog: (l, m) => console.log(`[${l}]`, m),
});
console.log(JSON.stringify(summary, null, 2));
const c = (sql) => db.prepare(sql).get();
console.log('files', c('SELECT count(*) n FROM files').n, 'tracks', c('SELECT count(*) n FROM tracks').n,
  'cueTracks', c('SELECT count(*) n FROM tracks WHERE sub_index > 0').n, 'albums', c('SELECT count(*) n FROM albums').n,
  'singles', c('SELECT count(*) n FROM albums WHERE is_single = 1').n, 'covers', c('SELECT count(*) n FROM covers').n,
  'albumsNoCover', c('SELECT count(*) n FROM albums WHERE cover_id IS NULL').n);
db.close();
