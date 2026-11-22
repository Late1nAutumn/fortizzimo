import Database from 'better-sqlite3';
import { migrate } from './migrate.js';
import { DB_BUSY_TIMEOUT_MS } from '../../shared/constants/index.js';

export function openDb(dbFile, { readonly = false, runMigrations = true } = {}) {
  const db = new Database(dbFile, { readonly });
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma(`busy_timeout = ${DB_BUSY_TIMEOUT_MS}`);
  db.pragma('temp_store = MEMORY');
  if (runMigrations && !readonly) migrate(db);
  return db;
}
