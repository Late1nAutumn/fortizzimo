import path from 'node:path';
import { app } from 'electron';
import { DATA_DIR_NAME, DB_FILE_NAME, DEV_APP_DIR_ENV, DEV_APP_DIR_DEFAULT } from '../../shared/constants/index.js';

// Determine the portable application directory (FR-80). No side effects.
export function resolveAppDir() {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR;
  if (app.isPackaged) return path.dirname(process.execPath);
  return process.env[DEV_APP_DIR_ENV] || path.join(app.getAppPath(), DEV_APP_DIR_DEFAULT);
}

export function resolveDataPaths(appDir) {
  const dataDir = path.join(appDir, DATA_DIR_NAME);
  return {
    appDir,
    dataDir,
    dbFile: path.join(dataDir, DB_FILE_NAME),
    coversDir: path.join(dataDir, 'covers'),
    logsDir: path.join(dataDir, 'logs'),
    electronDir: path.join(dataDir, 'electron'),
  };
}

// Redirect every Electron/Chromium storage location into data/ (FR-81).
export function applyElectronPaths(p) {
  app.setPath('userData', path.join(p.electronDir, 'userData'));
  app.setPath('sessionData', path.join(p.electronDir, 'session'));
  app.setPath('crashDumps', path.join(p.electronDir, 'crashDumps'));
  app.setAppLogsPath(path.join(p.logsDir, 'electron'));
  app.commandLine.appendSwitch('disk-cache-dir', path.join(p.electronDir, 'cache'));
}

// Locations of bundled binaries (mpv, helper).
export function resolveVendorPaths() {
  const base = app.isPackaged ? process.resourcesPath : path.join(app.getAppPath(), 'vendor');
  return {
    mpvExe: path.join(base, 'mpv', 'mpv.exe'),
    mpvCom: path.join(base, 'mpv', 'mpv.com'),
    helperExe: path.join(base, 'helper', 'FortizzimoHelper.exe'),
    iconFile: app.isPackaged ? path.join(process.resourcesPath, 'icon.ico') : path.join(app.getAppPath(), 'build', 'icon.ico'),
  };
}
