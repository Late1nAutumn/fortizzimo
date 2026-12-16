// Bootstrap: portable paths, writable check and single-instance lock run before anything
// else is loaded, so nothing touches %APPDATA% (FR-80..85).
import { app, dialog } from 'electron';
import { resolveAppDir, resolveDataPaths, applyElectronPaths } from './bootstrap/appPaths.js';
import { ensureWritable, notWritableMessage } from './bootstrap/writableCheck.js';
import { APP_NAME } from '../shared/constants/index.js';

const appDir = resolveAppDir();
const paths = resolveDataPaths(appDir);
const check = ensureWritable(appDir, paths.dataDir);

if (!check.ok) {
  dialog.showErrorBox(APP_NAME, notWritableMessage(appDir));
  app.exit(1);
} else if (process.argv.includes('--check')) {
  // Library Health check from the command line (docs/library-standard.md §11): no window, no lock.
  applyElectronPaths(paths);
  const { parseCheckArgs, runCheckCli } = await import('../checker/checkFolder.js');
  const { resolveVendorPaths } = await import('./bootstrap/appPaths.js');
  const path = await import('node:path');
  const code = await runCheckCli(parseCheckArgs(process.argv), {
    workDir: path.join(paths.dataDir, `check-${process.pid}`),
    mpvConsolePath: resolveVendorPaths().mpvCom,
  });
  app.exit(code);
} else {
  applyElectronPaths(paths);
  const { registerImageScheme } = await import('./protocol/imageProtocol.js');
  registerImageScheme();
  if (!app.requestSingleInstanceLock()) {
    app.exit(0);
  } else {
    const { startApp } = await import('./app.js');
    startApp(paths);
  }
}
