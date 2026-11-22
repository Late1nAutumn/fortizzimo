import path from 'node:path';
import { toRelKey } from '../../shared/pathUtil.js';

// Volume identity helpers (FR-86). Falls back to path parsing when the helper is unavailable.
export function createVolumeIdentity(helper, appDir) {
  async function getVolumeInfo(absPath) {
    try {
      return await helper.call('getVolumeInfo', { path: absPath });
    } catch {
      return { root: path.parse(absPath).root, serial: null, label: null, fs: null, capacity: null };
    }
  }
  return {
    getVolumeInfo,
    async listVolumes() {
      return helper.call('listVolumes');
    },
    async appVolume() {
      return getVolumeInfo(appDir);
    },
    toVolumeRelative(absPath, volumeRoot) {
      const rel = path.relative(volumeRoot, absPath);
      return '\\' + rel;
    },
    volRelKey(volRelPath) {
      return toRelKey(volRelPath.replace(/\//g, '\\'));
    },
  };
}
