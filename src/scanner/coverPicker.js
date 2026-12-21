import {
  COVER_NAME_RE,
  COVER_NAME_PRIORITY,
  COVER_EXT_PRIORITY,
  SINGLE_COVER_EXT_RE,
  WMP_ART_RE,
  DISC_DIR_RE,
  COVER_SRC_KIND,
  FILE_NAME_INVALID_RE,
  FILE_NAME_INVALID_REPLACEMENT,
  FILE_NAME_TRIM_RE,
} from '../shared/constants/index.js';
import { baseOfRel, dirOfRel, toRelKey, stemOf, extOf } from '../shared/pathUtil.js';
import { normalizeText } from '../shared/textNormalize.js';

const WMP_FOLDER_NAME = 'folder.jpg';

// A directory Windows Media Player wrote album art into (its Folder.jpg is not trustworthy).
export function isWmpDir(images) {
  return images.some((im) => WMP_ART_RE.test(baseOfRel(im.relPath)));
}

function rank(name) {
  const lower = name.toLowerCase();
  const n = COVER_NAME_PRIORITY.indexOf(stemOf(lower));
  const e = COVER_EXT_PRIORITY.indexOf(extOf(lower));
  return n * COVER_EXT_PRIORITY.length + e;
}

/**
 * Standard cover files of one directory, best first (S-COV-1/2/5).
 * @param {{relPath: string}[]} images images directly in the directory
 */
export function standardCovers(images) {
  const wmp = isWmpDir(images);
  return images
    .filter((im) => {
      const name = baseOfRel(im.relPath);
      if (!COVER_NAME_RE.test(name)) return false;
      return !(wmp && name.toLowerCase() === WMP_FOLDER_NAME);
    })
    .sort((a, b) => rank(baseOfRel(a.relPath)) - rank(baseOfRel(b.relPath)));
}

/**
 * Fallback (S-COV-8): the only image of a directory, whatever its name, when that directory
 * belongs to one album. WMP leftovers do not count; formats thumbnails can't be made from are skipped.
 */
export function soleImage(images) {
  const wmp = isWmpDir(images);
  const rest = images.filter((im) => {
    const name = baseOfRel(im.relPath);
    return !WMP_ART_RE.test(name) && !(wmp && name.toLowerCase() === WMP_FOLDER_NAME);
  });
  if (rest.length !== 1) return [];
  const name = baseOfRel(rest[0].relPath);
  // A standard name is already a candidate via standardCovers.
  return SINGLE_COVER_EXT_RE.test(name) && !COVER_NAME_RE.test(name) ? [rest[0]] : [];
}

// Images named like one of the audio files ("Song.mp3" -> "Song.jpg") (S-COV-7).
function sameNameImages(images, trackRelPaths) {
  const stems = new Set(trackRelPaths.map((p) => normalizeText(stemOf(baseOfRel(p)))));
  return images.filter((im) => {
    const name = baseOfRel(im.relPath);
    return SINGLE_COVER_EXT_RE.test(name) && stems.has(normalizeText(stemOf(name)));
  });
}

// Comparable file-name stem: normalized like album identity, with characters Windows forbids as '_'.
function fileNameKey(s) {
  return normalizeText(s).replace(FILE_NAME_INVALID_RE, FILE_NAME_INVALID_REPLACEMENT).replace(FILE_NAME_TRIM_RE, '');
}

// Images named after the album ("Dark Passion Play.jpg") in a shared folder (S-COV-7 step 4).
export function albumNameImages(images, albumTitle) {
  const key = fileNameKey(albumTitle);
  if (!key) return [];
  return images.filter((im) => {
    const name = baseOfRel(im.relPath);
    return SINGLE_COVER_EXT_RE.test(name) && fileNameKey(stemOf(name)) === key;
  });
}

// The directory unit root: the parent of a disc folder (Disc 1, CD2...), else the folder itself.
export function unitRootOf(dirRel) {
  return dirRel && DISC_DIR_RE.test(baseOfRel(dirRel)) ? dirOfRel(dirRel) : dirRel;
}

const folder = (im) => ({ kind: COVER_SRC_KIND.FOLDER, relPath: im.relPath });

/**
 * Ordered cover candidates for an album or single (docs/library-standard.md §6).
 * album: { title, primaryDirRel, disc1DirRel, firstTrackRelPath, isSingle, sharedDir, trackRelPaths, override }
 *   disc1DirRel: the "Disc 1" folder of a multi-disc album, else null
 *   sharedDir:   the directory unit holds more than one album / single (S-COV-6)
 * @param {(dirKey: string) => {relPath: string}[]} imagesInDir
 */
export function coverCandidates(album, imagesInDir) {
  const out = [];
  if (album.override) out.push({ kind: album.override.kind, relPath: album.override.relPath, override: true });
  const embedded = album.firstTrackRelPath ? [{ kind: COVER_SRC_KIND.EMBEDDED, relPath: album.firstTrackRelPath }] : [];
  const root = unitRootOf(album.primaryDirRel);
  const rootImages = imagesInDir(toRelKey(root));

  if (album.sharedDir) {
    out.push(...embedded);
    const dirImages = imagesInDir(toRelKey(album.primaryDirRel));
    out.push(...sameNameImages(dirImages, album.trackRelPaths || []).map(folder));
    // A single's "album" is its own title, already covered by the same-name image.
    if (!album.isSingle) out.push(...albumNameImages(dirImages, album.title).map(folder));
    return out;
  }
  if (album.isSingle) {
    out.push(...embedded);
    out.push(...standardCovers(rootImages).map(folder));
    out.push(...sameNameImages(rootImages, album.trackRelPaths || []).map(folder));
    out.push(...soleImage(rootImages).map(folder));
    return out;
  }
  const disc1Images = album.disc1DirRel ? imagesInDir(toRelKey(album.disc1DirRel)) : [];
  out.push(...standardCovers(rootImages).map(folder));
  out.push(...standardCovers(disc1Images).map(folder));
  out.push(...embedded);
  out.push(...soleImage(rootImages).map(folder));
  out.push(...soleImage(disc1Images).map(folder));
  return out;
}

/**
 * Candidates for one disc of a multi-disc album (§6.2): the disc folder's standard cover,
 * then the disc's first embedded picture, then the disc folder's only image. The caller drops a result equal to the album cover.
 * disc: { dirRel: disc folder or null, firstTrackRelPath }
 */
export function discCoverCandidates(disc, imagesInDir) {
  const out = [];
  const images = disc.dirRel ? imagesInDir(toRelKey(disc.dirRel)) : [];
  out.push(...standardCovers(images).map(folder));
  if (disc.firstTrackRelPath) out.push({ kind: COVER_SRC_KIND.EMBEDDED, relPath: disc.firstTrackRelPath });
  out.push(...soleImage(images).map(folder));
  return out;
}
