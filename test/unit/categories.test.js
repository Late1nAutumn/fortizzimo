import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../src/main/db/connection.js';
import { createCategoryRepo } from '../../src/main/db/repos/categoryRepo.js';

const online = () => true;

// Minimal rows: one library, albums with N tracks each.
function seed(db) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO libraries (id, name, root_mode, root_path, vol_rel_path, vol_rel_key, created_at) VALUES (1,'L','absolute','X:\\\\m','\\\\m','\\\\m',?)`,
  ).run(now);
  const insAlbum = db.prepare(
    `INSERT INTO albums (library_id, group_key, title, album_artist, track_count, disc_count, primary_dir_key, sort_title, sort_artist, added_at)
     VALUES (1, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
  );
  const insFile = db.prepare(
    `INSERT INTO files (library_id, rel_path, rel_key, dir_key, kind, ext, size, mtime_ms, scanned_at) VALUES (1, ?, ?, ?, 'audio', 'flac', 1, 1, 1)`,
  );
  const insTrack = db.prepare(
    `INSERT INTO tracks (library_id, file_id, rel_key, sub_index, title, dir_key, album_id, sort_key) VALUES (1, ?, ?, 0, ?, ?, ?, ?)`,
  );
  const ids = {};
  const add = (key, title, artist, n) => {
    const albumId = Number(insAlbum.run(key, title, artist, n, key, title.toLowerCase(), artist.toLowerCase(), now).lastInsertRowid);
    for (let i = 1; i <= n; i++) {
      const rel = `${key}/${i}.flac`;
      const fileId = Number(insFile.run(rel, rel, key).lastInsertRowid);
      insTrack.run(fileId, rel, `${title} ${i}`, key, albumId, String(i).padStart(4, '0'));
    }
    ids[key] = albumId;
  };
  add('a', 'Alpha', 'Zed', 2);
  add('b', 'Beta', 'Amy', 3);
  add('c', 'Gamma', 'Bob', 2);
  add('s', 'Single', 'Sue', 1);
  return ids;
}

describe('categories (FR-94)', () => {
  let db;
  let repo;
  let album;
  beforeEach(() => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fz-cat-'));
    db = openDb(path.join(dir, 'library.db'));
    album = seed(db);
    repo = createCategoryRepo(db, online);
  });

  it('builds a tree with subtree counts and an uncategorized count without one-track albums', () => {
    const top = repo.create(null, 'Top');
    const sub = repo.create(top, 'Sub');
    repo.assign([album.a], top);
    repo.assign([album.b, album.c], sub);
    const t = repo.tree();
    const byId = new Map(t.nodes.map((n) => [n.id, n]));
    expect(byId.get(top).totalCount).toBe(3);
    expect(byId.get(top).albumCount).toBe(1);
    expect(byId.get(sub).totalCount).toBe(2);
    expect(t.uncategorized).toBe(0);
    repo.assign([album.c], null);
    expect(repo.tree().uncategorized).toBe(1);
  });

  it('keeps one category per album', () => {
    const x = repo.create(null, 'X');
    const y = repo.create(null, 'Y');
    repo.assign([album.a], x);
    repo.assign([album.a], y);
    expect(db.prepare('SELECT count(*) AS n FROM category_albums').get().n).toBe(1);
    expect(repo.albums(y).map((a) => a.id)).toEqual([album.a]);
    expect(repo.albums(y)[0].categoryId).toBe(y);
  });

  it('moves with re-indexing and rejects cycles', () => {
    const a = repo.create(null, 'A');
    const b = repo.create(null, 'B');
    const c = repo.create(null, 'C');
    const a1 = repo.create(a, 'A1');
    repo.move(c, null, 0);
    const pos = () => Object.fromEntries(repo.tree().nodes.map((n) => [n.name, [n.parentId, n.position]]));
    expect(pos()).toMatchObject({ C: [null, 0], A: [null, 1], B: [null, 2] });
    repo.move(b, a, 0);
    expect(pos()).toMatchObject({ C: [null, 0], A: [null, 1], B: [a, 0], A1: [a, 1] });
    expect(() => repo.move(a, a1, 0)).toThrow();
    expect(() => repo.move(a, a, 0)).toThrow();
  });

  it('deletes a subtree and frees its albums', () => {
    const top = repo.create(null, 'Top');
    const sub = repo.create(top, 'Sub');
    repo.assign([album.a], top);
    repo.assign([album.b], sub);
    expect(repo.removalImpact(top)).toEqual({ subcategories: 1, albums: 2 });
    repo.remove(top);
    expect(repo.tree().nodes).toEqual([]);
    expect(db.prepare('SELECT count(*) AS n FROM category_albums').get().n).toBe(0);
    expect(repo.tree().uncategorized).toBe(3);
  });

  it('lists subtree tracks in tree order, then album artist / title, then track order', () => {
    const top = repo.create(null, 'Top');
    const sub = repo.create(top, 'Sub');
    repo.assign([album.b, album.c], sub); // Amy - Beta, Bob - Gamma
    repo.assign([album.a], top); // Zed - Alpha: parent comes first in pre-order
    const titles = repo.tracks(top).map((t) => t.title);
    expect(titles).toEqual(['Alpha 1', 'Alpha 2', 'Beta 1', 'Beta 2', 'Beta 3', 'Gamma 1', 'Gamma 2']);
    expect(repo.tracks(top)[2].categoryId).toBe(sub);
  });

  it('keeps assignments across album rebuilds (same group_key, new album id)', () => {
    const x = repo.create(null, 'X');
    repo.assign([album.a], x);
    db.prepare('UPDATE tracks SET album_id = NULL WHERE album_id = ?').run(album.a);
    db.prepare('DELETE FROM albums WHERE id = ?').run(album.a);
    expect(repo.tree().nodes[0].totalCount).toBe(0);
    const id = Number(
      db
        .prepare(
          `INSERT INTO albums (library_id, group_key, title, album_artist, track_count, disc_count, primary_dir_key, sort_title, sort_artist, added_at)
           VALUES (1, 'a', 'Alpha', 'Zed', 2, 1, 'a', 'alpha', 'zed', 0)`,
        )
        .run().lastInsertRowid,
    );
    expect(repo.albums(x).map((a) => a.id)).toEqual([id]);
  });
});
