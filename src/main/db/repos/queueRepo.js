export function createQueueRepo(db) {
  return {
    load() {
      return db.prepare('SELECT * FROM queue_items ORDER BY position').all();
    },
    // items: [{library_id, rel_key, sub_index, snap_title, snap_artist, snap_album, snap_duration_sec}]
    save: db.transaction((items) => {
      db.prepare('DELETE FROM queue_items').run();
      const ins = db.prepare(
        `INSERT INTO queue_items (position, library_id, rel_key, sub_index, snap_title, snap_artist, snap_album, snap_duration_sec)
         VALUES (?,?,?,?,?,?,?,?)`,
      );
      items.forEach((it, i) =>
        ins.run(i, it.library_id, it.rel_key, it.sub_index, it.snap_title, it.snap_artist, it.snap_album, it.snap_duration_sec),
      );
    }),
  };
}
