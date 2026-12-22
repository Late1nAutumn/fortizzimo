// Build the Windows installer with the release version from build/version.json.
// The version lives apart from package.json: "next" is the version this build gets, and
// after a successful build its third number goes up by one for the next build.
// electron-builder receives it as extraMetadata, so the installer name, the exe file
// version and app.getVersion() in the packaged app all show it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const versionFile = path.join(root, 'build', 'version.json');
const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)$/;

const info = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
const m = VERSION_RE.exec(info.next || '');
if (!m) {
  console.error(`build/version.json: "next" must look like 1.0.0, got ${JSON.stringify(info.next)}`);
  process.exit(1);
}
const version = info.next;
console.log(`Building Fortizzimo ${version}`);

const steps = [
  ['npm', ['run', 'build:helper']],
  ['node', ['scripts/verify-vendor.js']],
  ['npx', ['electron-vite', 'build']],
  ['npx', ['electron-builder', '--win', 'nsis', `-c.extraMetadata.version=${version}`]],
];
for (const [cmd, args] of steps) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error(`Build failed at: ${cmd} ${args.join(' ')} (version stays ${version})`);
    process.exit(r.status ?? 1);
  }
}

const next = `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
fs.writeFileSync(versionFile, `${JSON.stringify({ ...info, next }, null, 2)}\n`);
console.log(`Built ${version}; next build will be ${next}`);
