export function createCueRepo(db) {
  return {
    getOverride(libraryId, cueRelKey) {
      return db.prepare('SELECT encoding FROM cue_encoding_overrides WHERE library_id = ? AND cue_rel_key = ?').get(libraryId, cueRelKey)?.encoding ?? null;
    },
    setOverride(libraryId, cueRelKey, encoding) {
      if (encoding == null) {
        db.prepare('DELETE FROM cue_encoding_overrides WHERE library_id = ? AND cue_rel_key = ?').run(libraryId, cueRelKey);
        return;
      }
      db.prepare(
        `INSERT INTO cue_encoding_overrides (library_id, cue_rel_key, encoding, updated_at) VALUES (?,?,?,?)
         ON CONFLICT(library_id, cue_rel_key) DO UPDATE SET encoding = excluded.encoding, updated_at = excluded.updated_at`,
      ).run(libraryId, cueRelKey, encoding, Date.now());
    },
    cueFile(libraryId, cueRelKey) {
      return db.prepare(`SELECT rel_path, dir_key, cue_enc_used FROM files WHERE library_id = ? AND rel_key = ? AND kind = 'cue'`).get(libraryId, cueRelKey);
    },
  };
}
