// Check that bundled binaries exist before packaging.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const required = [
  'vendor/mpv/mpv.exe',
  'vendor/mpv/mpv.com',
  'vendor/helper/FortizzimoHelper.exe',
];
const missing = required.filter((p) => !fs.existsSync(path.join(root, p)));
if (missing.length) {
  console.error('Missing vendor files:\n  ' + missing.join('\n  '));
  console.error('See vendor/README.md for how to obtain them.');
  process.exit(1);
}
console.log('vendor ok');
