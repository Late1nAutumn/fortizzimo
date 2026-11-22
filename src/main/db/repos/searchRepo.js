import { SEARCH_LIMIT_PER_GROUP } from '../../../shared/constants/index.js';
import { normalizeText, escapeLike } from '../../../shared/textNormalize.js';
import { TRACK_COLS, toTrackDto } from './trackSql.js';

// FTS5 trigram search (design §5.11). LIKE on a trigram table uses the index for terms >= 3 chars.
export function createSearchRepo(db, isOnline) {
  return {
    search(q, { limitPerGroup = SEARCH_LIMIT_PER_GROUP } = {}) {
      const terms = normalizeText(q).split(' ').filter(Boolean);
      if (!terms.length) return { albums: [], artists: [], tracks: [] };
      const where = terms.map(() => `text LIKE '%' || ? || '%' ESCAPE '\\'`).join(' AND ');
      const params = terms.map(escapeLike);
      const active = 'library_id IN (SELECT id FROM libraries WHERE removed_at IS NULL)';
      const ids = (kind) =>
        db
          .prepare(`SELECT ref_id FROM search_fts WHERE kind = ? AND ${active} AND ${where} LIMIT ?`)
          .all(kind, ...params, limitPerGroup)
          .map((r) => r.ref_id);

      const trackIds = ids('track');
      const trackStmt = db.prepare(`SELECT ${TRACK_COLS} FROM tracks t JOIN files f ON f.id = t.file_id WHERE t.id = ?`);
      const tracks = trackIds.map((id) => trackStmt.get(id)).filter(Boolean).map((r) => toTrackDto(r, isOnline));

      const albumIds = ids('album');
      const albumStmt = db.prepare(
        `SELECT a.id, a.library_id, a.title, a.album_artist, a.year, a.is_single, a.track_count, c.hash AS cover_hash
         FROM albums a LEFT JOIN covers c ON c.id = a.cover_id WHERE a.id = ?`,
      );
      const albums = albumIds
        .map((id) => albumStmt.get(id))
        .filter(Boolean)
        .map((r) => ({
          id: r.id, libraryId: r.library_id, title: r.title, albumArtist: r.album_artist, year: r.year,
          isSingle: !!r.is_single, trackCount: r.track_count, coverHash: r.cover_hash, available: isOnline(r.library_id),
        }));

      const artistNames = [...new Set(ids('artist'))];
      const artists = artistNames.map((name) => ({ name }));
      return { albums, artists, tracks };
    },
  };
}
