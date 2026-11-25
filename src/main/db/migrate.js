import m001 from './migrations/001_init.js';
import m002 from './migrations/002_cover_overrides.js';
import m003 from './migrations/003_categories.js';

const MIGRATIONS = [m001, m002, m003];

export function migrate(db) {
  const current = db.pragma('user_version', { simple: true });
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}
