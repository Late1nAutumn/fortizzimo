import {
  COVER_NAME_RE,
  COVER_NAME_PRIORITY,
  COVER_SUBDIR_RE,
  DISC_DIR_RE,
  COVER_SRC_KIND,
  COVER_FRONT_HINT_RE,
  COVER_NOT_FRONT_RE,
  COVER_SQUARE_RATIO,
  COVER_WIDE_RATIO,
  COVER_SCORE,
} from '../shared/constants/index.js';
import { baseOfRel, dirOfRel, toRelKey, stemOf } from '../shared/pathUtil.js';
import { normalizeText } from '../shared/textNormalize.js';

function namePriority(fileName) {
  const lower = fileName.toLowerCase();
  const i = COVER_NAME_PRIORITY.findIndex((p) => lower.startsWith(p));
  return i < 0 ? COVER_NAME_PRIORITY.length : i;
}

/**
 * Ordered cover candidates for an album (FR-41).
 * - An override chosen by the user comes first.
 * - Shared directory (it holds several albums, e.g. a "misc" folder of singles): folder-level
 *   images would be reused by every album there, so only the embedded picture and images named
 *   like one of the album's audio files (or its title) qualify.
 * - Otherwise: cover/folder/front images, embedded picture, then the other images of the
 *   directory and its scans/artwork subfolders (DIR_IMAGE, ranked later by rankLooseImages).
 * @param {{primaryDirRel: string, firstTrackRelPath: string|null, sharedDir?: boolean,
 *          trackRelPaths?: string[], title?: string, override?: {kind: string, relPath: string}|null}} album
 * @param {(dirKey: string) => {relPath: string}[]} imagesInDir
 * @param {(dirKey: string) => string[]} childDirsOf   child dir rel paths
 */
export function coverCandidates(album, imagesInDir, childDirsOf) {
  const out = [];
  if (album.override) out.push({ kind: album.override.kind, relPath: album.override.relPath, override: true });

  if (album.sharedDir) {
    if (album.firstTrackRelPath) out.push({ kind: COVER_SRC_KIND.EMBEDDED, relPath: album.firstTrackRelPath });
    const stems = new Set((album.trackRelPaths || []).map((p) => normalizeText(stemOf(baseOfRel(p)))));
    if (album.title) stems.add(normalizeText(album.title));
    for (const img of imagesInDir(toRelKey(album.primaryDirRel))) {
      if (stems.has(normalizeText(stemOf(baseOfRel(img.relPath))))) out.push({ kind: COVER_SRC_KIND.FOLDER, relPath: img.relPath });
    }
    return out;
  }

  const dirs = [album.primaryDirRel];
  const name = baseOfRel(album.primaryDirRel);
  if (album.primaryDirRel && DISC_DIR_RE.test(name)) dirs.push(dirOfRel(album.primaryDirRel));

  const named = [];
  for (const d of dirs) {
    for (const img of imagesInDir(toRelKey(d))) {
      if (COVER_NAME_RE.test(baseOfRel(img.relPath))) named.push(img);
    }
  }
  named.sort((a, b) => namePriority(baseOfRel(a.relPath)) - namePriority(baseOfRel(b.relPath)));
  for (const img of named) out.push({ kind: COVER_SRC_KIND.FOLDER, relPath: img.relPath });

  if (album.firstTrackRelPath) out.push({ kind: COVER_SRC_KIND.EMBEDDED, relPath: album.firstTrackRelPath });

  const namedKeys = new Set(named.map((n) => n.relPath));
  for (const d of dirs) {
    for (const img of imagesInDir(toRelKey(d))) {
      if (!namedKeys.has(img.relPath)) out.push({ kind: COVER_SRC_KIND.DIR_IMAGE, relPath: img.relPath, inSubdir: false });
    }
    for (const child of childDirsOf(toRelKey(d))) {
      if (!COVER_SUBDIR_RE.test(baseOfRel(child))) continue;
      for (const img of imagesInDir(toRelKey(child))) out.push({ kind: COVER_SRC_KIND.DIR_IMAGE, relPath: img.relPath, inSubdir: true });
    }
  }
  return out;
}

function firstNumber(stem) {
  const m = /(\d+)/.exec(stem);
  return m ? Number(m[1]) : null;
}

/**
 * Rank loose images: the front cover is usually named so, roughly square, and the first scan;
 * booklet spreads are wide, and back/disc/obi scans are named as such. Size breaks ties.
 * @param {{relPath: string, inSubdir: boolean, width: number, height: number}[]} images
 */
export function rankLooseImages(images) {
  const nums = images.map((im) => firstNumber(stemOf(baseOfRel(im.relPath)))).filter((n) => n != null);
  const minNum = nums.length ? Math.min(...nums) : null;
  const scored = images.map((im) => {
    const stem = stemOf(baseOfRel(im.relPath));
    let score = 0;
    if (COVER_FRONT_HINT_RE.test(stem)) score += COVER_SCORE.FRONT_HINT;
    if (COVER_NOT_FRONT_RE.test(stem)) score += COVER_SCORE.NOT_FRONT;
    if (im.width && im.height) {
      const ratio = Math.max(im.width, im.height) / Math.min(im.width, im.height);
      if (ratio <= COVER_SQUARE_RATIO) score += COVER_SCORE.SQUARE;
      else if (ratio >= COVER_WIDE_RATIO) score += COVER_SCORE.WIDE;
    }
    if (minNum != null && firstNumber(stem) === minNum) score += COVER_SCORE.FIRST_NUMBER;
    if (!im.inSubdir) score += COVER_SCORE.MAIN_DIR;
    return { im, score, area: (im.width || 0) * (im.height || 0) };
  });
  scored.sort((a, b) => b.score - a.score || b.area - a.area);
  return scored.map((s) => s.im);
}
