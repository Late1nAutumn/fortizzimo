import {
  DISC_DIR_RE,
  DISC_SUFFIX_RE,
  FILENAME_ARTIST_TITLE_RE,
  VARIOUS_ARTISTS,
  UNKNOWN_ARTIST,
  GROUP_KEY_SEP,
  SINGLE_GROUP_PREFIX,
} from '../shared/constants/index.js';
import { normalizeText } from '../shared/textNormalize.js';
import { stemOf } from '../shared/pathUtil.js';

function cleanName(s) {
  return s.replace(/\+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Fill missing title/artist (docs/library-standard.md §4.2). Mutates and returns track.
 * The album name is never inferred (S-GEN-2): a track without ALBUM is a single (S-SGL-1).
 * track: { title, artist, album, albumArtist, fileName, ... }
 */
export function inferFallback(track) {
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
    track.isSingle = true;
    track.album = track.title;
    if (!track.albumArtist) track.albumArtist = track.artist || UNKNOWN_ARTIST;
  }
  return track;
}

// "X (Disc 2)" -> { base: "X", disc: 2 }; null when the title has no disc marker.
export function splitDiscSuffix(title) {
  if (!title) return null;
  const m = DISC_SUFFIX_RE.exec(title);
  if (!m || m.index === 0) return null;
  const base = title.slice(0, m.index).trim();
  return base ? { base, disc: Number(m[1]) } : null;
}

/**
 * Compilation rule inside one directory unit (dir, or sibling disc dirs) (S-ALB-3): tracks with
 * the same album title whose effective album artists (album_artist, else artist) differ all
 * get "Various Artists". Titles with a disc marker are NOT merged (S-DISC-5).
 * Mutates albumArtist of the unit's tracks.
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
    const artists = new Set(list.map((t) => normalizeText(t.albumArtist || t.artist || '')));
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
