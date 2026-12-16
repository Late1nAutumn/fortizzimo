// Library Health check of a folder (docs/library-standard.md §11), for agents and scripts.
// Usage: npm run check:cli -- <folder> [--out <file>] [--format json|md]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCheckArgs, runCheckCli } from '../src/checker/checkFolder.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = parseCheckArgs(['--check', ...process.argv.slice(2)]);
const mpv = path.join(here, '..', 'vendor', 'mpv', 'mpv.com');
const code = await runCheckCli(args, {
  workDir: fs.mkdtempSync(path.join(os.tmpdir(), 'fz-check-')),
  mpvConsolePath: fs.existsSync(mpv) ? mpv : null,
});
process.exit(code);
