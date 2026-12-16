import { CUE_STATUS, SCAN_ERROR_STAGE, FILE_PARSE_STATUS } from '../../../shared/constants/index.js';

// Plain rows of one library for the Health check (src/checker/healthCheck.js).
export function loadHealthData(db, libraryId, root) {
  const files = db
    .prepare(
      `SELECT rel_path, kind, t_title, t_artist, t_album, t_disc_no, t_track_no, t_year, t_legacy, duration_sec
       FROM files WHERE library_id = ? AND parse_status = 'ok'`,
    )
    .all(libraryId)
    .map((r) => ({
      relPath: r.rel_path, kind: r.kind, tTitle: r.t_title, tArtist: r.t_artist, tAlbum: r.t_album,
      tDiscNo: r.t_disc_no, tTrackNo: r.t_track_no, tYear: r.t_year, tLegacy: r.t_legacy, durationSec: r.duration_sec,
    }));
  const tracks = db
    .prepare(
      `SELECT t.album_id, f.rel_path, t.sub_index, t.cue_sheet_id, t.title, t.artist, t.album, t.disc_no, t.disc_subtitle,
              t.track_no, t.year
       FROM tracks t JOIN files f ON f.id = t.file_id WHERE t.library_id = ? ORDER BY t.sort_key`,
    )
    .all(libraryId)
    .map((r) => ({
      albumId: r.album_id, relPath: r.rel_path, subIndex: r.sub_index, cueSheetId: r.cue_sheet_id, title: r.title,
      artist: r.artist, album: r.album, discNo: r.disc_no, discSubtitle: r.disc_subtitle, trackNo: r.track_no, year: r.year,
    }));
  const albums = db
    .prepare(
      `SELECT a.id, a.title, a.album_artist, a.is_single, a.track_count, a.disc_count, a.cover_id, c.width, c.height
       FROM albums a LEFT JOIN covers c ON c.id = a.cover_id WHERE a.library_id = ?`,
    )
    .all(libraryId)
    .map((r) => ({
      id: r.id, title: r.title, albumArtist: r.album_artist, isSingle: !!r.is_single, trackCount: r.track_count,
      discCount: r.disc_count, coverId: r.cover_id, coverWidth: r.width, coverHeight: r.height,
    }));
  const cueFiles = db
    .prepare(
      `SELECT f.rel_path, cs.encoding_used FROM cue_sheets cs JOIN files f ON f.id = cs.cue_file_id
       WHERE cs.library_id = ? AND cs.status = ?`,
    )
    .all(libraryId, CUE_STATUS.ACTIVE)
    .map((r) => ({ relPath: r.rel_path, encodingUsed: r.encoding_used }));
  const cueFileErrors = db
    .prepare(
      `SELECT rel_path, message FROM scan_errors
       WHERE stage = ? AND scan_run_id = (SELECT max(id) FROM scan_runs WHERE library_id = ?)`,
    )
    .all(SCAN_ERROR_STAGE.CUE_FILE_REF, libraryId)
    .map((r) => ({ relPath: r.rel_path, message: r.message }));
  const videoFiles = db
    .prepare('SELECT rel_path FROM files WHERE library_id = ? AND parse_status = ? ORDER BY rel_key')
    .all(libraryId, FILE_PARSE_STATUS.VIDEO)
    .map((r) => r.rel_path);
  return { root, files, tracks, albums, cueFiles, cueFileErrors, videoFiles };
}
