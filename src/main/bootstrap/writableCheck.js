import fs from 'node:fs';
import path from 'node:path';
import { APP_NAME } from '../../shared/constants/index.js';

// FR-82/83: make sure data/ can be created and written. Never falls back elsewhere.
export function ensureWritable(appDir, dataDir) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const probe = path.join(dataDir, `.write-test-${process.pid}`);
    fs.writeFileSync(probe, 'ok');
    const back = fs.readFileSync(probe, 'utf8');
    fs.rmSync(probe, { force: true });
    if (back !== 'ok') throw new Error('read-back mismatch');
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

export function notWritableMessage(appDir) {
  return (
    `${APP_NAME} stores all its data next to the executable and needs write access to "${appDir}". ` +
    `Please move the application folder to a writable location (e.g. D:\\Apps\\${APP_NAME}) and start it again.`
  );
}
