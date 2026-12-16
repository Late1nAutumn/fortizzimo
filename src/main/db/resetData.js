import { SETTING, SCAN_PARSER_VERSION_KEY_PREFIX } from '../../shared/constants/index.js';

// Everything the user added or the scanner derived from it. Children before parents (foreign keys).
const DATA_TABLES = Object.freeze([
  'search_fts',
  'scan_errors',
  'scan_runs',
  'category_albums',
  'categories',
  'cover_overrides',
  'playlist_entries',
  'playlists',
  'queue_items',
  'tracks',
  'cue_sheets',
  'disc_covers',
  'albums',
  'cue_encoding_overrides',
  'files',
  'covers',
  'library_exclusions',
  'libraries',
]);
// Preferences: removed only when the user also asks to reset settings.
const SETTINGS_TABLES = Object.freeze(['volume_memory', 'audio_devices', 'settings']);
// Settings that point at data being removed; cleared even when preferences are kept.
const DATA_BOUND_SETTINGS = Object.freeze([
  SETTING.PLAYER_CURRENT_INDEX,
  SETTING.PLAYER_POSITION_SEC,
  SETTING.PLAYER_SHUFFLE_ORDER,
  SETTING.UI_LIBRARY_FILTER,
]);

/**
 * Deletes all libraries, scan results, covers, playlists, queue, categories and cover overrides
 * (FR-99e). Music files on disk are never touched. Thumbnail files are removed by the caller.
 * @param {import('better-sqlite3').Database} db
 * @param {{includeSettings?: boolean}} opts
 */
export function resetUserData(db, { includeSettings = false } = {}) {
  const tables = includeSettings ? [...DATA_TABLES, ...SETTINGS_TABLES] : DATA_TABLES;
  db.transaction(() => {
    for (const t of tables) db.prepare(`DELETE FROM ${t}`).run();
    if (!includeSettings) {
      const del = db.prepare('DELETE FROM settings WHERE key = ?');
      for (const k of DATA_BOUND_SETTINGS) del.run(k);
      // Per-library keys: library ids are reused after the reset.
      db.prepare("DELETE FROM settings WHERE key LIKE ? ESCAPE '!'").run(`${SCAN_PARSER_VERSION_KEY_PREFIX.replace(/[!%_]/g, (c) => `!${c}`)}%`);
    }
    const seq = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'").get();
    if (seq) db.prepare(`DELETE FROM sqlite_sequence WHERE name IN (${tables.map(() => '?').join(',')})`).run(...tables);
  })();
  db.exec('VACUUM');
}
