import path from 'node:path';
import { CUE_MOJIBAKE_MAX } from '../shared/constants/index.js';
import { toRelKey, dirOfRel, stemOf } from '../shared/pathUtil.js';
import { naturalCompare } from '../shared/naturalSort.js';

// Resolve "dir/../x.flac" style relative paths inside the library ('/' separated).
function joinRel(dirRel, name) {
  const joined = path.posix.normalize((dirRel ? dirRel + '/' : '') + name.replace(/\\/g, '/'));
  if (joined.startsWith('..')) return null;
  return joined.replace(/^\.\//, '');
}

/**
 * Resolve a CUE FILE reference to an audio file rel path (FR-26).
 * @param {string} cueDirRel  directory of the cue ('' for root)
 * @param {string} fileName   FILE argument
 * @param {object} lookup     { byKey: Map<relKey, audioEntry>, audioInDir(dirRel): audioEntry[] }
 * @param {number|null} lastIndexSec  INDEX 01 of last track in this FILE section
 * @returns {object|null} audio entry ({relPath, relKey, durationSec})
 */
export function resolveFileRef(cueDirRel, fileName, lookup, lastIndexSec = null) {
  const direct = joinRel(cueDirRel, fileName);
  if (direct) {
    const hit = lookup.byKey.get(toRelKey(direct));
    if (hit) return hit;
  }

  const refDir = direct ? dirOfRel(direct) : cueDirRel;
  const wantStem = stemOf(fileName.replace(/\\/g, '/').split('/').pop()).normalize('NFC').toLowerCase();
  for (const dir of new Set([refDir, cueDirRel])) {
    const inDir = lookup.audioInDir(dir);
    const sameStem = inDir.filter((a) => stemOf(a.relPath.split('/').pop()).normalize('NFC').toLowerCase() === wantStem);
    if (sameStem.length >= 1) return sameStem[0];
  }

  const inCueDir = lookup.audioInDir(cueDirRel);
  if (inCueDir.length === 1) return inCueDir[0];
  if (lastIndexSec != null) {
    const whole = inCueDir.filter((a) => a.durationSec != null && a.durationSec >= lastIndexSec);
    if (whole.length === 1) return whole[0];
  }
  return null;
}

/**
 * Pick one CUE among those referencing the same audio file (FR-29).
 * candidates: [{ cueRelPath, mojibake, allFilesResolved, trackCount, ... }]
 */
export function chooseCue(candidates) {
  const sorted = [...candidates].sort((a, b) => {
    const ca = a.mojibake <= CUE_MOJIBAKE_MAX ? 0 : 1;
    const cb = b.mojibake <= CUE_MOJIBAKE_MAX ? 0 : 1;
    if (ca !== cb) return ca - cb;
    if (a.allFilesResolved !== b.allFilesResolved) return a.allFilesResolved ? -1 : 1;
    if (a.trackCount !== b.trackCount) return b.trackCount - a.trackCount;
    return naturalCompare(a.cueRelPath, b.cueRelPath);
  });
  return { chosen: sorted[0], rejected: sorted.slice(1) };
}
