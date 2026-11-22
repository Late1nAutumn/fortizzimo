import {
  DISC_DIR_RE,
  ARTIST_ALBUM_DIR_RE,
  TRACK_PREFIX_RE,
  FILENAME_ARTIST_TITLE_RE,
  ALBUM_DIR_MIN_FILES,
  ALBUM_DIR_TRACKNO_RATIO,
  VARIOUS_ARTISTS,
  UNKNOWN_ARTIST,
  GROUP_KEY_SEP,
  SINGLE_GROUP_PREFIX,
} from '../shared/constants/index.js';
import { normalizeText } from '../shared/textNormalize.js';
import { stemOf } from '../shared/pathUtil.js';

const DISC_REASON = Object.freeze({ R1: 'R1', R2: 'R2', R3: 'R3', R4: 'R4' });

function cleanName(s) {
  return s.replace(/\+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function splitArtistAlbum(dirName) {
  const m = ARTIST_ALBUM_DIR_RE.exec(dirName);
  if (!m) return null;
  return { artist: cleanName(m[1]), album: cleanName(m[2]) };
}

/**
 * Decide whether a directory "looks like an album directory" (FR-35/37, design §5.4).
 * dirCtx: { name, isRoot, hasCue, parentName, parentIsRoot, audio: [{fileName, trackNo}] }
 */
export function isAlbumDir(dirCtx) {
  if (dirCtx.hasCue) return { isAlbum: true, reason: DISC_REASON.R1, albumNameSource: dirCtx.name };
  if (!dirCtx.isRoot && DISC_DIR_RE.test(dirCtx.name)) {
    const src = dirCtx.parentIsRoot || !dirCtx.parentName ? dirCtx.name : dirCtx.parentName;
    return { isAlbum: true, reason: DISC_REASON.R2, albumNameSource: src };
  }
  if (!dirCtx.isRoot && ARTIST_ALBUM_DIR_RE.test(dirCtx.name)) {
    return { isAlbum: true, reason: DISC_REASON.R3, albumNameSource: dirCtx.name };
  }
  const n = dirCtx.audio.length;
  if (n >= ALBUM_DIR_MIN_FILES) {
    const numbered = dirCtx.audio.filter((a) => a.trackNo != null || TRACK_PREFIX_RE.test(stemOf(a.fileName))).length;
    if (numbered / n >= ALBUM_DIR_TRACKNO_RATIO) {
      return { isAlbum: true, reason: DISC_REASON.R4, albumNameSource: dirCtx.name };
    }
  }
  return { isAlbum: false, reason: null, albumNameSource: null };
}

/**
 * Fill missing title/artist/album/albumArtist (FR-35/37). Mutates and returns track.
 * track: { title, artist, album, albumArtist, fileName, relKey, ... }
 */
export function inferFallback(track, dirCtx, albumDirCache) {
  if (!track.title) {
    const stem = stemOf(track.fileName);
    const m = FILENAME_ARTIST_TITLE_RE.exec(stem);
    if (m && !track.artist) {
      track.artist = cleanName(m[1]);
      track.title = cleanName(m[2]);
    } else {
      track.title = cleanName(stem) || stem;
    }
  }
  if (!track.album) {
    let verdict = albumDirCache?.get(dirCtx.dirKey);
    if (!verdict) {
      verdict = isAlbumDir(dirCtx);
      albumDirCache?.set(dirCtx.dirKey, verdict);
    }
    if (verdict.isAlbum) {
      const parsed = verdict.reason === 'R1' || verdict.reason === 'R3' || verdict.reason === 'R2'
        ? splitArtistAlbum(verdict.albumNameSource)
        : null;
      if (parsed) {
        track.album = parsed.album;
        if (!track.albumArtist) track.albumArtist = parsed.artist;
        if (!track.artist) track.artist = parsed.artist;
      } else {
        track.album = cleanName(verdict.albumNameSource);
      }
    } else {
      track.isSingle = true;
      track.album = track.title;
      if (!track.albumArtist) track.albumArtist = track.artist || UNKNOWN_ARTIST;
    }
  }
  return track;
}

/**
 * Compilation rule (FR-36a). unitTracks: tracks of one directory unit (dir, or sibling disc dirs).
 * Mutates albumArtist of matching tracks.
 */
export function applyCompilationRule(unitTracks) {
  const groups = new Map();
  for (const t of unitTracks) {
    if (t.isSingle) continue;
    const k = normalizeText(t.album);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    if (list.some((t) => t.albumArtist)) continue;
    const artists = new Set(list.map((t) => normalizeText(t.artist)));
    if (artists.size >= 2) {
      for (const t of list) t.albumArtist = VARIOUS_ARTISTS;
    }
  }
}

// Directory unit key: sibling disc dirs (CD1, CD2...) share their parent's unit.
export function unitKeyFor(dirKey, dirName) {
  if (dirName && DISC_DIR_RE.test(dirName)) {
    const i = dirKey.lastIndexOf('/');
    return 'disc:' + (i < 0 ? '' : dirKey.slice(0, i));
  }
  return 'dir:' + dirKey;
}

export function groupKey(track) {
  if (track.isSingle) return SINGLE_GROUP_PREFIX + GROUP_KEY_SEP + track.relKey;
  const artist = track.albumArtist || track.artist || UNKNOWN_ARTIST;
  return normalizeText(artist) + GROUP_KEY_SEP + normalizeText(track.album);
}
