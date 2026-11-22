import fs from 'node:fs';
import path from 'node:path';
import log from 'electron-log/main.js';
import { LOG_SCOPE, LOG_MAX_BYTES, LOG_ARCHIVES_KEPT } from '../../shared/constants/index.js';

let logsDirPath = null;
const loggers = new Map();

function rotate(oldLogFile) {
  const file = oldLogFile.toString();
  for (let i = LOG_ARCHIVES_KEPT - 1; i >= 1; i--) {
    const src = `${file}.${i}`;
    if (fs.existsSync(src)) fs.renameSync(src, `${file}.${i + 1}`);
  }
  try {
    fs.renameSync(file, `${file}.1`);
  } catch {
    // ignore
  }
}

export function initLogger(logsDir) {
  logsDirPath = logsDir;
  fs.mkdirSync(logsDir, { recursive: true });
  for (const scope of Object.values(LOG_SCOPE)) {
    const l = log.create({ logId: scope });
    l.transports.file.resolvePathFn = () => path.join(logsDir, `${scope}.log`);
    l.transports.file.maxSize = LOG_MAX_BYTES;
    l.transports.file.archiveLogFn = rotate;
    l.transports.console.level = process.env.NODE_ENV === 'development' ? 'info' : false;
    loggers.set(scope, l);
  }
}

export function getLogger(scope = LOG_SCOPE.MAIN) {
  return loggers.get(scope) || console;
}

export function logsDir() {
  return logsDirPath;
}
