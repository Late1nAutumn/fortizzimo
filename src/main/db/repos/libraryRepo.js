export function createLibraryRepo(db) {
  const cols = `id, name, root_mode, root_path, vol_rel_path, vol_serial, vol_label, vol_fs, vol_capacity, vol_rel_key,
    last_scan_at, last_scan_status, created_at, removed_at`;
  return {
    list() {
      return db.prepare(`SELECT ${cols} FROM libraries WHERE removed_at IS NULL ORDER BY id`).all();
    },
    get(id) {
      return db.prepare(`SELECT ${cols} FROM libraries WHERE id = ?`).get(id);
    },
    insert(lib) {
      return db
        .prepare(
          `INSERT INTO libraries (name, root_mode, root_path, vol_rel_path, vol_serial, vol_label, vol_fs, vol_capacity,
            vol_rel_key, created_at) VALUES (@name, @root_mode, @root_path, @vol_rel_path, @vol_serial, @vol_label,
            @vol_fs, @vol_capacity, @vol_rel_key, @created_at)`,
        )
        .run(lib).lastInsertRowid;
    },
    updateRoot(id, f) {
      db.prepare(
        `UPDATE libraries SET root_mode=@root_mode, root_path=@root_path, vol_rel_path=@vol_rel_path,
          vol_serial=@vol_serial, vol_label=@vol_label, vol_fs=@vol_fs, vol_capacity=@vol_capacity,
          vol_rel_key=@vol_rel_key WHERE id=@id`,
      ).run({ ...f, id });
    },
    // FR-3: soft delete; keep identity, exclusions and CUE overrides; drop scanned data.
    softRemove: db.transaction((id) => {
      db.prepare('UPDATE libraries SET removed_at = ? WHERE id = ?').run(Date.now(), id);
      db.prepare('DELETE FROM search_fts WHERE library_id = ?').run(id);
      db.prepare('DELETE FROM tracks WHERE library_id = ?').run(id);
      db.prepare('DELETE FROM cue_sheets WHERE library_id = ?').run(id);
      db.prepare('DELETE FROM albums WHERE library_id = ?').run(id);
      db.prepare('DELETE FROM files WHERE library_id = ?').run(id);
      db.prepare('DELETE FROM scan_runs WHERE library_id = ?').run(id);
    }),
    findRemovedByIdentity(volSerial, volRelKey) {
      return db
        .prepare(
          `SELECT ${cols} FROM libraries WHERE removed_at IS NOT NULL AND vol_serial = ? AND vol_rel_key = ?
           ORDER BY removed_at DESC LIMIT 1`,
        )
        .get(volSerial, volRelKey);
    },
    restore(id, f) {
      db.prepare(
        `UPDATE libraries SET removed_at=NULL, name=@name, root_mode=@root_mode, root_path=@root_path,
          vol_rel_path=@vol_rel_path, vol_serial=@vol_serial, vol_label=@vol_label, vol_fs=@vol_fs,
          vol_capacity=@vol_capacity, vol_rel_key=@vol_rel_key WHERE id=@id`,
      ).run({ ...f, id });
    },
    exclusions(id) {
      return db.prepare('SELECT rel_path FROM library_exclusions WHERE library_id = ? ORDER BY rel_key').all(id).map((r) => r.rel_path);
    },
    setExclusions: db.transaction((id, items) => {
      db.prepare('DELETE FROM library_exclusions WHERE library_id = ?').run(id);
      const ins = db.prepare('INSERT OR IGNORE INTO library_exclusions (library_id, rel_key, rel_path) VALUES (?,?,?)');
      for (const it of items) ins.run(id, it.relKey, it.relPath);
    }),
    counts(id) {
      return db
        .prepare(
          `SELECT (SELECT count(*) FROM tracks WHERE library_id = ?) AS tracks,
                  (SELECT count(*) FROM albums WHERE library_id = ?) AS albums`,
        )
        .get(id, id);
    },
    // Random audio/CUE files spread across directories (one per directory), for remap verification.
    sampleFiles(id, n) {
      return db
        .prepare(
          `SELECT rel_path FROM (
             SELECT rel_path, ROW_NUMBER() OVER (PARTITION BY dir_key ORDER BY random()) AS rn
             FROM files WHERE library_id = ? AND kind IN ('audio','cue'))
           WHERE rn = 1 ORDER BY random() LIMIT ?`,
        )
        .all(id, n)
        .map((r) => r.rel_path);
    },
  };
}
