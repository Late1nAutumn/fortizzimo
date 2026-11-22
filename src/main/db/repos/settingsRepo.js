export function createSettingsRepo(db) {
  const getStmt = db.prepare('SELECT value_json FROM settings WHERE key = ?');
  const setStmt = db.prepare(
    'INSERT INTO settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json',
  );
  return {
    get(key, def = null) {
      const r = getStmt.get(key);
      if (!r) return def;
      try {
        return JSON.parse(r.value_json);
      } catch {
        return def;
      }
    },
    set(key, value) {
      setStmt.run(key, JSON.stringify(value));
    },
    all() {
      const o = {};
      for (const r of db.prepare('SELECT key, value_json FROM settings').all()) {
        try {
          o[r.key] = JSON.parse(r.value_json);
        } catch {
          // skip corrupt value
        }
      }
      return o;
    },
  };
}
