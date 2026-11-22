import { ALBUM_SORT, SORT_DIR, TRACK_SORT } from '../../../shared/constants/index.js';
import { TRACK_COLS, toTrackDto } from './trackSql.js';
import { escapeLike } from '../../../shared/textNormalize.js';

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

const ALBUM_COLS = `a.id, a.library_id, a.title, a.album_artist, a.year, a.genre, a.is_single, a.track_count,
  a.disc_count, a.total_duration_sec, a.primary_dir_key, c.hash AS cover_hash`;

function albumDto(r, isOnline) {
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
    available: isOnline(r.library_id),
  };
}

export function createBrowseRepo(db, isOnline) {
  // Hot statement (player state is resolved several times per second).
  const trackByRefStmt = db.prepare(
    `SELECT t.*, f.rel_path, f.ext, f.duration_sec AS file_duration FROM tracks t JOIN files f ON f.id = t.file_id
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
        .prepare(`SELECT ${ALBUM_COLS} FROM albums a LEFT JOIN covers c ON c.id = a.cover_id WHERE 1=1
          ${libFilter('a', libraryId)}${activeLibs('a')} ORDER BY ${orderSql}`)
        .all()
        .map((r) => albumDto(r, isOnline));
    },
    album(id) {
      const r = db.prepare(`SELECT ${ALBUM_COLS}, c.src_kind, c.src_rel_path FROM albums a LEFT JOIN covers c ON c.id = a.cover_id WHERE a.id = ?`).get(id);
      if (!r) return null;
      return { ...albumDto(r, isOnline), coverSource: r.src_kind || null };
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
    // Folder view (FR-48): immediate subdirectories and tracks of one directory.
    folder(libraryId, dirRel) {
      const prefix = dirRel ? dirRel.toLowerCase() + '/' : '';
      const dirKeys = db
        .prepare(`SELECT DISTINCT dir_key FROM files WHERE library_id = ? AND (? = '' OR dir_key LIKE ? || '%' ESCAPE '\\')`)
        .all(libraryId, prefix, escapeLike(prefix))
        .map((r) => r.dir_key);
      const sampleRel = db.prepare('SELECT rel_path FROM files WHERE library_id = ? AND dir_key = ? LIMIT 1');
      const children = new Map();
      for (const dk of dirKeys) {
        if (!dk.startsWith(prefix) || dk === dirRel.toLowerCase()) continue;
        const rest = dk.slice(prefix.length);
        if (!rest) continue;
        const childKey = rest.split('/')[0];
        if (children.has(childKey)) continue;
        const rp = sampleRel.get(libraryId, dk)?.rel_path || '';
        const segs = rp.split('/');
        const depth = prefix ? prefix.split('/').length - 1 : 0;
        children.set(childKey, segs[depth] || childKey);
      }
      const tracks = db
        .prepare(`SELECT ${TRACK_COLS} FROM tracks t JOIN files f ON f.id = t.file_id WHERE t.library_id = ? AND t.dir_key = ? ORDER BY t.sort_key`)
        .all(libraryId, dirRel.toLowerCase())
        .map((r) => toTrackDto(r, isOnline));
      const dirs = [...children.values()].sort((a, b) => a.localeCompare(b));
      return { dirs, tracks };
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
