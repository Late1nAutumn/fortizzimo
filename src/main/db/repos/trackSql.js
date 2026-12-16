import { AVAILABILITY } from '../../../shared/constants/index.js';
import { describeQuality } from '../../../shared/quality.js';

// Common track projection (alias t = tracks, f = files).
export const TRACK_COLS = `t.id, t.library_id, t.rel_key, t.sub_index, t.title, t.artist, t.album, t.album_artist,
  t.album_id, t.duration_sec, t.track_no, t.disc_no, t.disc_subtitle, t.start_sec, t.end_sec, t.cue_sheet_id, f.ext, f.rel_path,
  f.codec, f.sample_rate, f.bit_depth, f.channels, f.bitrate`;

/**
 * @param {object} r row with TRACK_COLS
 * @param {(libraryId:number)=>boolean} isOnline
 */
export function toTrackDto(r, isOnline) {
  return {
    id: r.id,
    ref: { libraryId: r.library_id, relKey: r.rel_key, subIndex: r.sub_index },
    title: r.title,
    artist: r.artist,
    album: r.album,
    albumArtist: r.album_artist,
    albumId: r.album_id,
    durationSec: r.duration_sec,
    trackNo: r.track_no,
    discNo: r.disc_no,
    discSubtitle: r.disc_subtitle || null,
    format: r.ext,
    sampleRate: r.sample_rate,
    bitDepth: r.bit_depth,
    quality: describeQuality({
      format: r.ext, codec: r.codec, sampleRate: r.sample_rate, bitDepth: r.bit_depth, channels: r.channels, bitrate: r.bitrate,
    }),
    isCue: r.sub_index > 0,
    availability: isOnline(r.library_id) ? AVAILABILITY.AVAILABLE : AVAILABILITY.OFFLINE,
  };
}

// Resolve a list of stable refs (playlist/queue rows) via LEFT JOIN semantics (design §4.2).
export function resolveRefs(db, rows, isOnline) {
  const stmt = db.prepare(
    `SELECT ${TRACK_COLS} FROM tracks t JOIN files f ON f.id = t.file_id
     WHERE t.library_id = ? AND t.rel_key = ? AND t.sub_index = ?`,
  );
  return rows.map((row) => {
    const t = stmt.get(row.library_id, row.rel_key, row.sub_index);
    const ref = { libraryId: row.library_id, relKey: row.rel_key, subIndex: row.sub_index };
    if (!t) {
      return {
        ref,
        trackId: null,
        title: row.snap_title || row.rel_key.split('/').pop(),
        artist: row.snap_artist,
        album: row.snap_album,
        durationSec: row.snap_duration_sec,
        availability: AVAILABILITY.MISSING,
      };
    }
    const dto = toTrackDto(t, isOnline);
    return { ...dto, ref, trackId: t.id };
  });
}
