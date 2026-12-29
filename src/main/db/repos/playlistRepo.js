import { resolveRefs } from './trackSql.js';

export function createPlaylistRepo(db, isOnline) {
  return {
    list() {
      return db
        .prepare(
          `SELECT p.id, p.name, p.updated_at, (SELECT count(*) FROM playlist_entries e WHERE e.playlist_id = p.id) AS n
           FROM playlists p ORDER BY p.position, p.id`,
        )
        .all()
        .map((r) => ({ id: r.id, name: r.name, entryCount: r.n, updatedAt: r.updated_at }));
    },
    create(name) {
      const now = Date.now();
      return Number(db
        .prepare('INSERT INTO playlists (name, position, created_at, updated_at) VALUES (?, (SELECT coalesce(max(position), -1) + 1 FROM playlists), ?, ?)')
        .run(name, now, now).lastInsertRowid);
    },
    // Order of the playlists themselves. Playlists missing from ids keep their order after the listed ones.
    setOrder: db.transaction((ids) => {
      const all = db.prepare('SELECT id FROM playlists ORDER BY position, id').all().map((r) => r.id);
      const listed = new Set(ids);
      const upd = db.prepare('UPDATE playlists SET position = ? WHERE id = ?');
      [...ids, ...all.filter((id) => !listed.has(id))].forEach((id, i) => upd.run(i, id));
    }),
    rename(id, name) {
      db.prepare('UPDATE playlists SET name = ?, updated_at = ? WHERE id = ?').run(name, Date.now(), id);
    },
    delete(id) {
      db.prepare('DELETE FROM playlists WHERE id = ?').run(id);
    },
    entries(id) {
      const rows = db.prepare('SELECT * FROM playlist_entries WHERE playlist_id = ? ORDER BY position').all(id);
      const resolved = resolveRefs(db, rows, isOnline);
      return resolved.map((r, i) => ({ ...r, entryId: rows[i].id }));
    },
    rawEntries(id) {
      return db.prepare('SELECT * FROM playlist_entries WHERE playlist_id = ? ORDER BY position').all(id);
    },
    // refs: [{library_id, rel_key, sub_index, title, artist, album, duration_sec}]
    addRefs: db.transaction((id, refs) => {
      const max = db.prepare('SELECT coalesce(max(position), -1) AS m FROM playlist_entries WHERE playlist_id = ?').get(id).m;
      const ins = db.prepare(
        `INSERT INTO playlist_entries (playlist_id, position, library_id, rel_key, sub_index, snap_title, snap_artist,
          snap_album, snap_duration_sec, added_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      );
      const now = Date.now();
      refs.forEach((r, i) => ins.run(id, max + 1 + i, r.library_id, r.rel_key, r.sub_index, r.title, r.artist, r.album, r.duration_sec, now));
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(now, id);
    }),
    removeEntries: db.transaction((id, entryIds) => {
      const del = db.prepare('DELETE FROM playlist_entries WHERE playlist_id = ? AND id = ?');
      for (const e of entryIds) del.run(id, e);
      const rows = db.prepare('SELECT id FROM playlist_entries WHERE playlist_id = ? ORDER BY position').all(id);
      const upd = db.prepare('UPDATE playlist_entries SET position = ? WHERE id = ?');
      rows.forEach((r, i) => upd.run(i, r.id));
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(Date.now(), id);
    }),
    reorder: db.transaction((id, entryIds) => {
      const upd = db.prepare('UPDATE playlist_entries SET position = ? WHERE id = ? AND playlist_id = ?');
      entryIds.forEach((e, i) => upd.run(i, e, id));
      db.prepare('UPDATE playlists SET updated_at = ? WHERE id = ?').run(Date.now(), id);
    }),
    // Refresh snapshot columns from resolvable tracks (design §4.2).
    refreshSnapshots() {
      db.prepare(
        `UPDATE playlist_entries SET
           snap_title = (SELECT t.title FROM tracks t WHERE t.library_id = playlist_entries.library_id AND t.rel_key = playlist_entries.rel_key AND t.sub_index = playlist_entries.sub_index),
           snap_artist = (SELECT t.artist FROM tracks t WHERE t.library_id = playlist_entries.library_id AND t.rel_key = playlist_entries.rel_key AND t.sub_index = playlist_entries.sub_index),
           snap_album = (SELECT t.album FROM tracks t WHERE t.library_id = playlist_entries.library_id AND t.rel_key = playlist_entries.rel_key AND t.sub_index = playlist_entries.sub_index),
           snap_duration_sec = (SELECT t.duration_sec FROM tracks t WHERE t.library_id = playlist_entries.library_id AND t.rel_key = playlist_entries.rel_key AND t.sub_index = playlist_entries.sub_index)
         WHERE EXISTS (SELECT 1 FROM tracks t WHERE t.library_id = playlist_entries.library_id AND t.rel_key = playlist_entries.rel_key AND t.sub_index = playlist_entries.sub_index)`,
      ).run();
    },
  };
}
