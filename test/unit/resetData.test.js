import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../src/main/db/connection.js';
import { resetUserData } from '../../src/main/db/resetData.js';
import { SETTING, SCAN_PARSER_VERSION_KEY_PREFIX } from '../../src/shared/constants/index.js';

const count = (db, t) => db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n;

function seed(db) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO libraries (id, name, root_mode, root_path, vol_rel_path, vol_rel_key, created_at) VALUES (1,'L','absolute','X:\\m','\\m','\\m',?)`,
  ).run(now);
  db.prepare(
    `INSERT INTO albums (id, library_id, group_key, title, album_artist, track_count, disc_count, primary_dir_key, sort_title, sort_artist, added_at)
     VALUES (1, 1, 'a', 'A', 'Z', 1, 1, 'a', 'a', 'z', ?)`,
  ).run(now);
  db.prepare(
    `INSERT INTO files (id, library_id, rel_path, rel_key, dir_key, kind, ext, size, mtime_ms, scanned_at) VALUES (1, 1, 'a/1.flac', 'a/1.flac', 'a', 'audio', 'flac', 1, 1, 1)`,
  ).run();
  db.prepare(
    `INSERT INTO tracks (library_id, file_id, rel_key, sub_index, title, dir_key, album_id, sort_key) VALUES (1, 1, 'a/1.flac', 0, 'T', 'a', 1, '1')`,
  ).run();
  db.prepare(`INSERT INTO categories (id, parent_id, name, position, created_at) VALUES (1, NULL, 'C', 0, ?)`).run(now);
  db.prepare(`INSERT INTO category_albums (library_id, group_key, category_id, added_at) VALUES (1, 'a', 1, ?)`).run(now);
  db.prepare(`INSERT INTO cover_overrides (library_id, group_key, src_kind, src_rel_path, updated_at) VALUES (1, 'a', 'file', 'a/c.jpg', ?)`).run(now);
  db.prepare(`INSERT INTO playlists (id, name, created_at, updated_at) VALUES (1, 'P', ?, ?)`).run(now, now);
  db.prepare(
    `INSERT INTO playlist_entries (playlist_id, position, library_id, rel_key, sub_index, added_at) VALUES (1, 0, 1, 'a/1.flac', 0, ?)`,
  ).run(now);
  db.prepare(`INSERT INTO queue_items (position, library_id, rel_key, sub_index) VALUES (0, 1, 'a/1.flac', 0)`).run();
  db.prepare(`INSERT INTO volume_memory (device_id, system_volume, app_volume, updated_at) VALUES ('d', 50, 70, ?)`).run(now);
  const set = db.prepare('INSERT INTO settings (key, value_json) VALUES (?, ?)');
  set.run(SETTING.UI_THEME, '"plum"');
  set.run(SETTING.PLAYER_CURRENT_INDEX, '0');
  set.run(SETTING.UI_LIBRARY_FILTER, '1');
  set.run(`${SCAN_PARSER_VERSION_KEY_PREFIX}1`, '2');
}

const DATA = ['libraries', 'files', 'tracks', 'albums', 'categories', 'category_albums', 'cover_overrides', 'playlists', 'playlist_entries', 'queue_items'];

describe('reset all data (FR-99e)', () => {
  let db;
  beforeEach(() => {
    db = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fz-reset-')), 'library.db'));
    seed(db);
  });

  it('removes user data but keeps preferences', () => {
    resetUserData(db);
    for (const t of DATA) expect(count(db, t), t).toBe(0);
    const keys = db.prepare('SELECT key FROM settings').all().map((r) => r.key);
    expect(keys).toEqual([SETTING.UI_THEME]);
    expect(count(db, 'volume_memory')).toBe(1);
  });

  it('also clears settings when asked', () => {
    resetUserData(db, { includeSettings: true });
    for (const t of [...DATA, 'settings', 'volume_memory']) expect(count(db, t), t).toBe(0);
  });
});
