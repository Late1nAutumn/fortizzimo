import { ALBUM_SORT, SORT_DIR, TRACK_SORT } from '../../../shared/constants/index.js';
import { TRACK_COLS, toTrackDto } from './trackSql.js';

const ALBUM_ORDER = Object.freeze({
  [ALBUM_SORT.TITLE]: 'a.sort_title',
  [ALBUM_SORT.ARTIST]: 'a.sort_artist, a.sort_title',
  [ALBUM_SORT.YEAR]: 'a.year IS NULL, a.year, a.sort_title',
  [ALBUM_SORT.ADDED]: 'a.added_at, a.id',
});
const TRACK_ORDER = Object.freeze({
  [TRACK_SORT.TITLE]: 't.title COLLATE NOCASE',
  [TRACK_SORT.ARTIST]: 't.artist COLLATE NOCASE, t.album COLLATE NOCASE, t.sort_key',
  [TRACK_SORT.ALBUM]: 't.album COLLATE NOCASE, t.sort_key',
  [TRACK_SORT.DURATION]: 't.duration_sec',
});

export const ALBUM_COLS = `a.id, a.library_id, a.title, a.album_artist, a.year, a.genre, a.is_single, a.track_count,
  a.disc_count, a.total_duration_sec, a.primary_dir_key, c.hash AS cover_hash,
  (SELECT ca.category_id FROM category_albums ca WHERE ca.library_id = a.library_id AND ca.group_key = a.group_key) AS category_id`;

export function albumDto(r, isOnline) {
  return {
    id: r.id,
    libraryId: r.library_id,
    title: r.title,
    albumArtist: r.album_artist,
    year: r.year,
    genre: r.genre,
    isSingle: !!r.is_single,
    trackCount: r.track_count,
    discCount: r.disc_count,
    totalDurationSec: r.total_duration_sec,
    coverHash: r.cover_hash || null,
    categoryId: r.category_id ?? null,
    available: isOnline(r.library_id),
  };
}

export function createBrowseRepo(db, isOnline) {
  // Hot statement (player state is resolved several times per second).
  const trackByRefStmt = db.prepare(
    `SELECT t.*, f.rel_path, f.ext, f.codec, f.sample_rate, f.bit_depth, f.channels, f.bitrate, f.duration_sec AS file_duration
     FROM tracks t JOIN files f ON f.id = t.file_id
     WHERE t.library_id = ? AND t.rel_key = ? AND t.sub_index = ?`,
  );
  const libFilter = (alias, libraryId) => (libraryId ? ` AND ${alias}.library_id = ${Number(libraryId)}` : '');
  const activeLibs = (alias) => ` AND ${alias}.library_id IN (SELECT id FROM libraries WHERE removed_at IS NULL)`;
  return {
    albums({ libraryId = null, sort = ALBUM_SORT.ARTIST, dir = SORT_DIR.ASC } = {}) {
      const order = ALBUM_ORDER[sort] || ALBUM_ORDER[ALBUM_SORT.ARTIST];
      const desc = dir === SORT_DIR.DESC ? ' DESC' : '';
      const orderSql = order.split(',').map((p) => p.trim() + desc).join(', ');
      return db
        .prepare(`SELECT ${ALBUM_COLS} FROM albums a LEFT JOIN covers c ON c.id = a.cover_id WHERE a.is_single = 0
          ${libFilter('a', libraryId)}${activeLibs('a')} ORDER BY ${orderSql}`)
        .all()
        .map((r) => albumDto(r, isOnline));
    },
    album(id) {
      const r = db.prepare(`SELECT ${ALBUM_COLS}, c.src_kind, c.src_rel_path FROM albums a LEFT JOIN covers c ON c.id = a.cover_id WHERE a.id = ?`).get(id);
      if (!r) return null;
      const discCovers = db
        .prepare('SELECT d.disc_no, c.hash FROM disc_covers d JOIN covers c ON c.id = d.cover_id WHERE d.album_id = ? ORDER BY d.disc_no')
        .all(id)
        .map((d) => ({ discNo: d.disc_no, coverHash: d.hash }));
      return { ...albumDto(r, isOnline), coverSource: r.src_kind || null, discCovers };
    },
    albumTracks(id) {
      return db
        .prepare(`SELECT ${TRACK_COLS} FROM tracks t JOIN files f ON f.id = t.file_id WHERE t.album_id = ? ORDER BY t.sort_key`)
        .all(id)
        .map((r) => toTrackDto(r, isOnline));
    },
    albumRefs(ids) {
      const stmt = db.prepare(
        `SELECT t.library_id, t.rel_key, t.sub_index, t.title, t.artist, t.album, t.duration_sec FROM tracks t WHERE t.album_id = ? ORDER BY t.sort_key`,
      );
      return ids.flatMap((id) => stmt.all(id));
    },
    artists({ libraryId = null } = {}) {
      return db
        .prepare(
          `SELECT a.album_artist AS name, count(*) AS album_count, sum(a.track_count) AS track_count
           FROM albums a WHERE a.is_single = 0 ${libFilter('a', libraryId)}${activeLibs('a')}
           GROUP BY a.album_artist COLLATE NOCASE ORDER BY a.album_artist COLLATE NOCASE`,
        )
        .all()
        .map((r) => ({ name: r.name, albumCount: r.album_count, trackCount: r.track_count }));
    },
    artistAlbums(name, libraryId = null) {
      return db
        .prepare(
          `SELECT ${ALBUM_COLS} FROM albums a LEFT JOIN covers c ON c.id = a.cover_id
           WHERE (a.album_artist = ? COLLATE NOCASE OR a.id IN (SELECT album_id FROM tracks WHERE artist = ? COLLATE NOCASE))
           ${libFilter('a', libraryId)}${activeLibs('a')} ORDER BY a.year IS NULL, a.year, a.sort_title`,
        )
        .all(name, name)
        .map((r) => albumDto(r, isOnline));
    },
    tracks({ libraryId = null, sort = TRACK_SORT.ARTIST, dir = SORT_DIR.ASC } = {}) {
      const order = TRACK_ORDER[sort] || TRACK_ORDER[TRACK_SORT.ARTIST];
      const desc = dir === SORT_DIR.DESC ? ' DESC' : '';
      const orderSql = order.split(',').map((p) => p.trim() + desc).join(', ');
      return db
        .prepare(`SELECT ${TRACK_COLS} FROM tracks t JOIN files f ON f.id = t.file_id WHERE 1=1
          ${libFilter('t', libraryId)}${activeLibs('t')} ORDER BY ${orderSql}`)
        .all()
        .map((r) => toTrackDto(r, isOnline));
    },
    // Singles (S-SGL-1/2): tracks of one-track or album-less groups, shown apart from albums.
    singles({ libraryId = null } = {}) {
      return db
        .prepare(`SELECT ${TRACK_COLS} FROM tracks t JOIN files f ON f.id = t.file_id JOIN albums a ON a.id = t.album_id
          WHERE a.is_single = 1 ${libFilter('t', libraryId)}${activeLibs('t')}
          ORDER BY t.artist COLLATE NOCASE, t.title COLLATE NOCASE`)
        .all()
        .map((r) => toTrackDto(r, isOnline));
    },
    trackRow(trackId) {
      return db
        .prepare(
          `SELECT t.*, f.rel_path, f.ext, f.codec, f.container, f.sample_rate, f.bit_depth, f.channels, f.bitrate,
                  f.duration_sec AS file_duration, cs.encoding_used, cf.rel_path AS cue_rel_path
           FROM tracks t JOIN files f ON f.id = t.file_id
           LEFT JOIN cue_sheets cs ON cs.id = t.cue_sheet_id
           LEFT JOIN files cf ON cf.id = cs.cue_file_id
           WHERE t.id = ?`,
        )
        .get(trackId);
    },
    trackByRef(ref) {
      return trackByRefStmt.get(ref.libraryId, ref.relKey, ref.subIndex);
    },
    coverForAlbum(albumId) {
      return db
        .prepare(
          `SELECT c.* FROM albums a JOIN covers c ON c.id = a.cover_id WHERE a.id = ?`,
        )
        .get(albumId);
    },
    coverByHash(hash) {
      return db.prepare('SELECT * FROM covers WHERE hash = ?').get(hash);
    },
  };
}
