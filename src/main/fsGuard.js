import path from 'node:path';
import { isSameOrInside } from '../shared/pathUtil.js';

// NFR-9: the only place the app writes files is the data directory.
let dataDirRoot = null;

export function setDataDir(dir) {
  dataDirRoot = path.resolve(dir);
}

export function assertInsideDataDir(p) {
  if (!dataDirRoot || !isSameOrInside(dataDirRoot, p)) {
    throw new Error(`Refusing to write outside the data directory: ${p}`);
  }
}
