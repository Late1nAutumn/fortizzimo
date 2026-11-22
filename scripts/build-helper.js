// Publish the NativeAOT helper into vendor/helper.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const proj = path.join(root, 'helper', 'FortizzimoHelper', 'FortizzimoHelper.csproj');
const out = path.join(root, 'vendor', 'helper');
// NativeAOT's linker discovery calls vswhere.exe, which is not on PATH by default.
const vsInstaller = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft Visual Studio', 'Installer');
const env = { ...process.env, PATH: `${vsInstaller};${process.env.PATH}` };
const r = spawnSync('dotnet', ['publish', proj, '-c', 'Release', '-r', 'win-x64', '-o', out, '--nologo'], {
  stdio: 'inherit',
  shell: false,
  env,
});
process.exit(r.status ?? 1);
