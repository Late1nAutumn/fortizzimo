import { normalizeText } from '../shared/textNormalize.js';
import { VARIOUS_ARTISTS, UNKNOWN_ARTIST } from '../shared/constants/index.js';
import { naturalKey } from '../shared/naturalSort.js';

// All scanner DB writes. Each method runs in its own transaction.
export function createDbWriter(db) {
  const upsertFile = db.prepare(`
    INSERT INTO files (library_id, rel_path, rel_key, dir_key, kind, ext, size, mtime_ms, parse_status,
      t_title, t_artist, t_album, t_album_artist, t_track_no, t_track_total, t_disc_no, t_disc_total,
      t_year, t_genre, t_compilation, duration_sec, codec, container, sample_rate, bit_depth, channels, bitrate,
      t_disc_subtitle, t_legacy, has_embedded_cover, embedded_cue, cue_text, cue_enc_detected, cue_enc_used, error_message, scanned_at)
    VALUES (@library_id, @rel_path, @rel_key, @dir_key, @kind, @ext, @size, @mtime_ms, @parse_status,
      @t_title, @t_artist, @t_album, @t_album_artist, @t_track_no, @t_track_total, @t_disc_no, @t_disc_total,
      @t_year, @t_genre, @t_compilation, @duration_sec, @codec, @container, @sample_rate, @bit_depth, @channels, @bitrate,
      @t_disc_subtitle, @t_legacy, @has_embedded_cover, @embedded_cue, @cue_text, @cue_enc_detected, @cue_enc_used, @error_message, @scanned_at)
    ON CONFLICT (library_id, rel_key) DO UPDATE SET
      rel_path=excluded.rel_path, dir_key=excluded.dir_key, kind=excluded.kind, ext=excluded.ext,
      size=excluded.size, mtime_ms=excluded.mtime_ms, parse_status=excluded.parse_status,
      t_title=excluded.t_title, t_artist=excluded.t_artist, t_album=excluded.t_album,
      t_album_artist=excluded.t_album_artist, t_track_no=excluded.t_track_no, t_track_total=excluded.t_track_total,
      t_disc_no=excluded.t_disc_no, t_disc_total=excluded.t_disc_total, t_year=excluded.t_year,
      t_genre=excluded.t_genre, t_compilation=excluded.t_compilation, duration_sec=excluded.duration_sec,
      codec=excluded.codec, container=excluded.container, sample_rate=excluded.sample_rate,
      bit_depth=excluded.bit_depth, channels=excluded.channels, bitrate=excluded.bitrate,
      t_disc_subtitle=excluded.t_disc_subtitle, t_legacy=excluded.t_legacy,
      has_embedded_cover=excluded.has_embedded_cover, embedded_cue=excluded.embedded_cue,
      cue_text=excluded.cue_text, cue_enc_detected=excluded.cue_enc_detected, cue_enc_used=excluded.cue_enc_used,
      error_message=excluded.error_message, scanned_at=excluded.scanned_at`);

  const deleteFile = db.prepare('DELETE FROM files WHERE id = ?');

  const commitDir = db.transaction((rows) => {
    for (const r of rows) upsertFile.run(r);
  });

  const removeFiles = db.transaction((ids) => {
    for (const id of ids) deleteFile.run(id);
  });

  const upsertTrack = db.prepare(`
    INSERT INTO tracks (library_id, file_id, rel_key, sub_index, cue_sheet_id, start_sec, end_sec, title, artist,
      album, album_artist, disc_no, disc_subtitle, track_no, year, genre, duration_sec, dir_key, is_single, group_key, sort_key)
    VALUES (@library_id, @file_id, @rel_key, @sub_index, @cue_sheet_id, @start_sec, @end_sec, @title, @artist,
      @album, @album_artist, @disc_no, @disc_subtitle, @track_no, @year, @genre, @duration_sec, @dir_key, @is_single, @group_key, @sort_key)
    ON CONFLICT (library_id, rel_key, sub_index) DO UPDATE SET
      file_id=excluded.file_id, cue_sheet_id=excluded.cue_sheet_id, start_sec=excluded.start_sec,
      end_sec=excluded.end_sec, title=excluded.title, artist=excluded.artist, album=excluded.album,
      album_artist=excluded.album_artist, disc_no=excluded.disc_no, disc_subtitle=excluded.disc_subtitle,
      track_no=excluded.track_no,
      year=excluded.year, genre=excluded.genre, duration_sec=excluded.duration_sec, dir_key=excluded.dir_key,
      is_single=excluded.is_single, group_key=excluded.group_key, sort_key=excluded.sort_key`);
  const insertCue = db.prepare(`
    INSERT INTO cue_sheets (library_id, cue_file_id, host_file_id, dir_key, ref_dir_keys, encoding_detected,
      encoding_used, mojibake_score, status, reject_reason, album_title, album_performer, genre, date, comment)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  // Replace the library's tracks and cue sheets with a freshly built set.
  const writeTracks = db.transaction((libraryId, built) => {
    db.prepare('UPDATE tracks SET cue_sheet_id = NULL WHERE library_id = ?').run(libraryId);
    db.prepare('DELETE FROM cue_sheets WHERE library_id = ?').run(libraryId);
    const cueIds = new Map();
    for (const c of built.cueSheets) {
      const s = c.sheet;
      const info = insertCue.run(
        libraryId, c.cueFileId, c.hostFileId, c.dirKey, JSON.stringify(c.refDirKeys), c.encodingDetected,
        c.encodingUsed, c.mojibake, c.status, c.rejectReason, s.title, s.performer, s.genre, s.date, s.comment,
      );
      cueIds.set(c.key, info.lastInsertRowid);
    }
    const keep = new Set();
    for (const t of built.tracks) {
      keep.add(t.subIndex + '|' + t.relKey);
      upsertTrack.run({
        library_id: libraryId,
        file_id: t.fileId,
        rel_key: t.relKey,
        sub_index: t.subIndex,
        cue_sheet_id: t.cueSheetKey ? cueIds.get(t.cueSheetKey) ?? null : null,
        start_sec: t.startSec,
        end_sec: t.endSec,
        title: t.title,
        artist: t.artist,
        album: t.album,
        album_artist: t.albumArtist,
        disc_no: t.discNo,
        disc_subtitle: t.discSubtitle || null,
        track_no: t.trackNo,
        year: t.year,
        genre: t.genre,
        duration_sec: t.durationSec,
        dir_key: t.dirKey,
        is_single: t.isSingle ? 1 : 0,
        group_key: t.groupKey,
        sort_key: t.sortKey,
      });
    }
    const del = db.prepare('DELETE FROM tracks WHERE id = ?');
    for (const r of db.prepare('SELECT id, rel_key, sub_index FROM tracks WHERE library_id = ?').all(libraryId)) {
      if (!keep.has(r.sub_index + '|' + r.rel_key)) del.run(r.id);
    }
  });

  // Recompute albums from tracks.group_key; keep album ids and added_at (design §5.2 group).
  const regroup = db.transaction((libraryId, now) => {
    const rows = db
      .prepare(
        `SELECT id, group_key, album, album_artist, artist, year, genre, disc_no, duration_sec, dir_key, is_single
         FROM tracks WHERE library_id = ? ORDER BY sort_key`,
      )
      .all(libraryId);
    const groups = new Map();
    for (const r of rows) {
      if (!groups.has(r.group_key)) groups.set(r.group_key, []);
      groups.get(r.group_key).push(r);
    }
    const existing = new Map(
      db.prepare('SELECT id, group_key, primary_dir_key FROM albums WHERE library_id = ?').all(libraryId).map((a) => [a.group_key, a]),
    );
    const insertAlbum = db.prepare(`
      INSERT INTO albums (library_id, group_key, title, album_artist, year, genre, is_single, track_count, disc_count,
        total_duration_sec, primary_dir_key, sort_title, sort_artist, added_at, cover_checked)
      VALUES (@library_id, @group_key, @title, @album_artist, @year, @genre, @is_single, @track_count, @disc_count,
        @total_duration_sec, @primary_dir_key, @sort_title, @sort_artist, @added_at, 0)`);
    const updateAlbum = db.prepare(`
      UPDATE albums SET title=@title, album_artist=@album_artist, year=@year, genre=@genre, is_single=@is_single,
        track_count=@track_count, disc_count=@disc_count, total_duration_sec=@total_duration_sec,
        primary_dir_key=@primary_dir_key, sort_title=@sort_title, sort_artist=@sort_artist,
        cover_checked = CASE WHEN primary_dir_key = @primary_dir_key THEN cover_checked ELSE 0 END
      WHERE id=@id`);
    const setAlbumId = db.prepare('UPDATE tracks SET album_id = ? WHERE id = ?');
    const seen = new Set();
    for (const [gk, list] of groups) {
      const first = list[0];
      const dirCount = new Map();
      let dur = 0;
      const discs = new Set();
      let year = null;
      let genre = null;
      for (const t of list) {
        dirCount.set(t.dir_key, (dirCount.get(t.dir_key) || 0) + 1);
        dur += t.duration_sec || 0;
        discs.add(t.disc_no || 1);
        if (t.year && (!year || t.year > year)) year = t.year;
        if (!genre && t.genre) genre = t.genre;
      }
      const primaryDir = [...dirCount.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const albumArtist = first.album_artist || first.artist || UNKNOWN_ARTIST;
      const p = {
        library_id: libraryId,
        group_key: gk,
        title: first.album,
        album_artist: albumArtist,
        year,
        genre,
        // S-SGL-1: only tracks without ALBUM are singles; a one-track album is still an album.
        is_single: first.is_single ? 1 : 0,
        track_count: list.length,
        disc_count: discs.size,
        total_duration_sec: dur,
        primary_dir_key: primaryDir,
        sort_title: naturalKey(normalizeText(first.album)),
        sort_artist: albumArtist === VARIOUS_ARTISTS ? '￿' : naturalKey(normalizeText(albumArtist)),
        added_at: now,
      };
      let albumId;
      const ex = existing.get(gk);
      if (ex) {
        albumId = ex.id;
        updateAlbum.run({ ...p, id: albumId });
      } else {
        albumId = insertAlbum.run(p).lastInsertRowid;
      }
      seen.add(gk);
      for (const t of list) setAlbumId.run(albumId, t.id);
    }
    const delAlbum = db.prepare('DELETE FROM albums WHERE id = ?');
    for (const [gk, a] of existing) if (!seen.has(gk)) delAlbum.run(a.id);
  });

  const rebuildSearch = db.transaction((libraryId) => {
    db.prepare('DELETE FROM search_fts WHERE library_id = ?').run(libraryId);
    const ins = db.prepare('INSERT INTO search_fts (text, kind, ref_id, library_id) VALUES (?,?,?,?)');
    for (const t of db.prepare('SELECT id, title, artist, album_artist, album FROM tracks WHERE library_id = ?').all(libraryId)) {
      ins.run(normalizeText([t.title, t.artist, t.album_artist, t.album].filter(Boolean).join(' ')), 'track', t.id, libraryId);
    }
    for (const a of db.prepare('SELECT id, title, album_artist FROM albums WHERE library_id = ?').all(libraryId)) {
      ins.run(normalizeText(a.title + ' ' + a.album_artist), 'album', a.id, libraryId);
    }
    const artists = new Set();
    for (const r of db
      .prepare('SELECT DISTINCT album_artist AS n FROM albums WHERE library_id = ? UNION SELECT DISTINCT artist FROM tracks WHERE library_id = ?')
      .all(libraryId, libraryId)) {
      if (r.n) artists.add(r.n);
    }
    // ref_id carries the display name for artist rows.
    for (const n of artists) ins.run(normalizeText(n), 'artist', n, libraryId);
  });

  return { commitDir, removeFiles, writeTracks, regroup, rebuildSearch };
}

// Remove covers no album references, returning thumbnail rel paths to delete.
export function collectOrphanCovers(db) {
  const rows = db
    .prepare(`SELECT id, thumb320_rel, thumb512_rel FROM covers
       WHERE id NOT IN (SELECT cover_id FROM albums WHERE cover_id IS NOT NULL)
         AND id NOT IN (SELECT cover_id FROM disc_covers)`)
    .all();
  const del = db.prepare('DELETE FROM covers WHERE id = ?');
  db.transaction(() => rows.forEach((r) => del.run(r.id)))();
  return rows.flatMap((r) => [r.thumb320_rel, r.thumb512_rel]);
}
