import {
  COVER_NAME_RE,
  COVER_NAME_PRIORITY,
  COVER_SUBDIR_RE,
  DISC_DIR_RE,
  COVER_SRC_KIND,
} from '../shared/constants/index.js';
import { baseOfRel, dirOfRel, toRelKey } from '../shared/pathUtil.js';

function namePriority(fileName) {
  const lower = fileName.toLowerCase();
  const i = COVER_NAME_PRIORITY.findIndex((p) => lower.startsWith(p));
  return i < 0 ? COVER_NAME_PRIORITY.length : i;
}

/**
 * Ordered cover candidates for an album (FR-41).
 * @param {{primaryDirRel: string, firstTrackRelPath: string|null}} album
 * @param {(dirKey: string) => {relPath: string}[]} imagesInDir
 * @param {(dirKey: string) => string[]} childDirsOf   child dir rel paths
 * @returns {Array<{kind: string, relPath: string, needsSize?: boolean}>}
 *   kind DIR_IMAGE entries share one group; caller picks the largest among them.
 */
export function coverCandidates(album, imagesInDir, childDirsOf) {
  const dirs = [album.primaryDirRel];
  const name = baseOfRel(album.primaryDirRel);
  if (album.primaryDirRel && DISC_DIR_RE.test(name)) dirs.push(dirOfRel(album.primaryDirRel));

  const out = [];
  const named = [];
  for (const d of dirs) {
    for (const img of imagesInDir(toRelKey(d))) {
      if (COVER_NAME_RE.test(baseOfRel(img.relPath))) named.push(img);
    }
  }
  named.sort((a, b) => namePriority(baseOfRel(a.relPath)) - namePriority(baseOfRel(b.relPath)));
  for (const img of named) out.push({ kind: COVER_SRC_KIND.FOLDER, relPath: img.relPath });

  if (album.firstTrackRelPath) out.push({ kind: COVER_SRC_KIND.EMBEDDED, relPath: album.firstTrackRelPath });

  const loose = [];
  for (const d of dirs) {
    loose.push(...imagesInDir(toRelKey(d)));
    for (const child of childDirsOf(toRelKey(d))) {
      if (COVER_SUBDIR_RE.test(baseOfRel(child))) loose.push(...imagesInDir(toRelKey(child)));
    }
  }
  const namedKeys = new Set(named.map((n) => n.relPath));
  for (const img of loose) {
    if (!namedKeys.has(img.relPath)) out.push({ kind: COVER_SRC_KIND.DIR_IMAGE, relPath: img.relPath, needsSize: true });
  }
  return out;
}
