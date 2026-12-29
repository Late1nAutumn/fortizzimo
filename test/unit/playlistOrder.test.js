import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { openDb } from '../../src/main/db/connection.js';
import { createPlaylistRepo } from '../../src/main/db/repos/playlistRepo.js';
import m011 from '../../src/main/db/migrations/011_playlist_position.js';
import { gapAt, moveToGap } from '../../src/renderer/util/listSelection.js';

describe('playlist order (FR-72a)', () => {
  it('starts from the old name order when the column is added', () => {
    const db = new Database(':memory:');
    db.exec("CREATE TABLE playlists (id INTEGER PRIMARY KEY, name TEXT NOT NULL); INSERT INTO playlists (name) VALUES ('b'), ('C'), ('a'), ('B')");
    const before = db.prepare('SELECT name FROM playlists ORDER BY name COLLATE NOCASE, id').all();
    db.exec(m011);
    expect(db.prepare('SELECT name FROM playlists ORDER BY position').all()).toEqual(before);
    expect(db.prepare('SELECT position FROM playlists ORDER BY position').all().map((r) => r.position)).toEqual([0, 1, 2, 3]);
  });

  it('appends new playlists, keeps the order on rename and stores a new order', () => {
    const repo = createPlaylistRepo(openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fz-pl-')), 'library.db')), () => true);
    const names = () => repo.list().map((p) => p.name).join('');
    const [z, a, m] = ['z', 'a', 'm'].map((n) => repo.create(n));
    expect(names()).toBe('zam');
    repo.setOrder([m, z, a]);
    expect(names()).toBe('mza');
    repo.rename(z, 'b');
    expect(names()).toBe('mba');
    repo.setOrder([a]); // unlisted playlists follow in their old order
    expect(names()).toBe('amb');
    repo.delete(m);
    repo.create('n');
    expect(names()).toBe('abn');
  });

  it('finds the insertion gap and moves into it', () => {
    const rows = [{ start: 0, end: 10 }, { start: 12, end: 22 }];
    expect([2, 8, 11, 20, 99].map((y) => gapAt(rows, y))).toEqual([0, 1, 1, 2, 2]);
    const l = ['a', 'b', 'c'];
    expect(moveToGap(l, 0, 3).join('')).toBe('bca');
    expect(moveToGap(l, 0, 2).join('')).toBe('bac');
    expect(moveToGap(l, 2, 0).join('')).toBe('cab');
  });
});
