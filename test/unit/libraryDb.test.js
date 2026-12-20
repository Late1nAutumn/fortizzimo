import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../../src/main/db/connection.js';
import { createLibraryRepo } from '../../src/main/db/repos/libraryRepo.js';
import { createSearchRepo } from '../../src/main/db/repos/searchRepo.js';
import { createPlaylistRepo } from '../../src/main/db/repos/playlistRepo.js';
import { createLibraryService } from '../../src/main/library/libraryService.js';
import { createRemapService } from '../../src/main/library/remapService.js';
import { runScan } from '../../src/scanner/scanCore.js';
import { REMAP_HINT } from '../../src/shared/constants/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const log = { info() {}, warn() {}, error() {} };

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'fz-test-'));
}

// A tiny "library" of files whose tags fail to parse is enough: untagged files still become tracks.
function makeLibrary(root) {
  fs.mkdirSync(path.join(root, 'Band - Album'), { recursive: true });
  fs.writeFileSync(path.join(root, 'Band - Album', '01 Lemon.mp3'), Buffer.alloc(16));
  fs.writeFileSync(path.join(root, 'Band - Album', '02 米津 Song.mp3'), Buffer.alloc(16));
  fs.writeFileSync(path.join(root, 'notes.txt'), 'ignored');
  fs.mkdirSync(path.join(root, 'itunes'));
  fs.writeFileSync(path.join(root, 'itunes', 'x.mp3'), Buffer.alloc(16));
}

describe('library + scan + playlists (integration)', () => {
  let db;
  let dataDir;
  let root;
  let repo;
  let volume;
  let svc;
  beforeEach(() => {
    dataDir = tmpDir();
    root = path.join(tmpDir(), 'music');
    makeLibrary(root);
    db = openDb(path.join(dataDir, 'library.db'));
    repo = createLibraryRepo(db);
    volume = { serial: 'AAAA0001', root: path.parse(root).root, capacity: 1000 };
    const volumeIdentity = {
      getVolumeInfo: async () => ({ root: volume.root, serial: volume.serial, label: 'X', fs: 'NTFS', capacity: volume.capacity }),
      appVolume: async () => ({ root: 'Q:\\', serial: 'FFFF0000' }),
      listVolumes: async () => [{ root: volume.root, serial: volume.serial, capacity: volume.capacity }],
      toVolumeRelative: (abs, vr) => '\\' + path.relative(vr, abs),
      volRelKey: (p) => p.toLowerCase(),
    };
    svc = createLibraryService({ libraryRepo: repo, volumeIdentity, appDir: 'Q:\\app', log });
    svc.volumeIdentity = volumeIdentity;
  });

  async function scanAll() {
    const libs = repo.list().map((l) => ({ id: l.id, root: svc.resolveRoot(l) }));
    return runScan({ db, dataDir, mpvConsolePath: null, libraries: libs, mode: 'incremental' });
  }

  it('scans, excludes, searches, and restores a removed library with its playlist entries (FR-3/3a, AC-1, AC-11)', async () => {
    const { library } = await svc.addLibrary(root);
    svc.setExclusions(library.id, ['itunes']);
    await scanAll();
    const tracks = db.prepare('SELECT rel_key, title, album FROM tracks').all();
    expect(tracks.map((t) => t.rel_key).sort()).toEqual(['band - album/01 lemon.mp3', 'band - album/02 米津 song.mp3']);
    // Untagged files are singles: the album is never taken from the folder name (S-GEN-2).
    expect(db.prepare('SELECT count(*) AS n FROM albums WHERE is_single = 1').get().n).toBe(2);

    const isOnline = () => true;
    const search = createSearchRepo(db, isOnline);
    expect(search.search('lemon').tracks).toHaveLength(1);
    expect(search.search('ＬＥＭＯＮ').tracks).toHaveLength(1);
    expect(search.search('米津').tracks).toHaveLength(1);

    const pl = createPlaylistRepo(db, isOnline);
    const pid = pl.create('Mix');
    const t = db.prepare('SELECT * FROM tracks LIMIT 1').get();
    pl.addRefs(pid, [{ library_id: t.library_id, rel_key: t.rel_key, sub_index: t.sub_index, title: t.title }]);
    expect(pl.entries(pid)[0].availability).toBe('available');

    svc.removeLibrary(library.id);
    expect(pl.entries(pid)[0].availability).toBe('missing');
    expect(pl.entries(pid)[0].title).toBe(t.title);

    const again = await svc.addLibrary(root);
    expect(again.restored).toBe(true);
    expect(again.library.id).toBe(library.id);
    expect(again.library.exclusions).toEqual(['itunes']);
    await scanAll();
    expect(pl.entries(pid)[0].availability).toBe('available');
  });

  it('marks deleted files missing on incremental rescan and restores them (AC-10, FR-79)', async () => {
    await svc.addLibrary(root);
    await scanAll();
    const pl = createPlaylistRepo(db, () => true);
    const pid = pl.create('P');
    const t = db.prepare(`SELECT * FROM tracks WHERE rel_key LIKE '%lemon%'`).get();
    pl.addRefs(pid, [{ library_id: t.library_id, rel_key: t.rel_key, sub_index: 0 }]);
    const f = path.join(root, 'Band - Album', '01 Lemon.mp3');
    const saved = fs.readFileSync(f);
    fs.rmSync(f);
    await scanAll();
    expect(pl.entries(pid)[0].availability).toBe('missing');
    fs.writeFileSync(f, saved);
    await scanAll();
    expect(pl.entries(pid)[0].availability).toBe('available');
  });

  it('retries files that failed to read on the next incremental scan (C-4)', async () => {
    const { library } = await svc.addLibrary(root);
    await scanAll();
    db.prepare("UPDATE files SET parse_status = 'error' WHERE library_id = ? AND rel_key LIKE '%lemon%'").run(library.id);
    const r = await scanAll();
    expect(r[0].modified).toBe(1);
    expect(db.prepare("SELECT parse_status FROM files WHERE rel_key LIKE '%lemon%'").get().parse_status).toBe('ok');
  });

  it('skips files with a video stream whatever the extension, keeps audio-only mp4 (S-GEN-5)', async () => {
    const fx = path.join(__dirname, '..', 'fixtures', 'video');
    fs.mkdirSync(path.join(root, 'PV'));
    fs.copyFileSync(path.join(fx, 'pv.mp4'), path.join(root, 'PV', 'pv.mp4'));
    fs.copyFileSync(path.join(fx, 'audio-only.mp4'), path.join(root, 'PV', 'audio.mp4'));
    const { library } = await svc.addLibrary(root);
    await scanAll();
    const keys = db.prepare('SELECT rel_key FROM tracks').all().map((t) => t.rel_key);
    expect(keys).toContain('pv/audio.mp4');
    expect(keys).not.toContain('pv/pv.mp4');
    expect(db.prepare("SELECT parse_status FROM files WHERE rel_key = 'pv/pv.mp4'").get().parse_status).toBe('video');
    // A rescan keeps the video out (the stored row is unchanged, not re-read as audio).
    await scanAll();
    expect(db.prepare('SELECT count(*) AS n FROM tracks WHERE library_id = ?').get(library.id).n).toBe(keys.length);
  });

  it('lists a one-track album as an album, not a single (S-SGL-1)', async () => {
    fs.copyFileSync(path.join(__dirname, '..', 'fixtures', 'tagged-album-track.m4a'), path.join(root, 'Band - Album', 'theme.m4a'));
    await svc.addLibrary(root);
    await scanAll();
    const a = db.prepare("SELECT is_single, track_count FROM albums WHERE title = 'Some OST'").get();
    expect(a).toEqual({ is_single: 0, track_count: 1 });
    // The three untagged files stay singles.
    expect(db.prepare('SELECT count(*) AS n FROM albums WHERE is_single = 1').get().n).toBe(3);
  });

  it('auto-remaps an offline library when its volume reappears (FR-87/88)', async () => {
    const { library } = await svc.addLibrary(root);
    await scanAll();
    // Simulate the drive letter changing: stored root no longer exists.
    db.prepare('UPDATE libraries SET root_path = ? WHERE id = ?').run('Z:\\nope\\music', library.id);
    await svc.refreshStatus();
    expect(svc.isOnline(library.id)).toBe(false);
    const settings = { get: (_k, d) => d };
    const remap = createRemapService({ libraryRepo: repo, libraryService: svc, volumeIdentity: svc.volumeIdentity, settings, log });
    const res = await remap.autoRemapOffline();
    expect(res).toHaveLength(1);
    expect(svc.isOnline(library.id)).toBe(true);
    expect(svc.resolveRoot(repo.get(library.id)).toLowerCase()).toBe(root.toLowerCase());

    // A different serial is not matched.
    db.prepare('UPDATE libraries SET root_path = ? WHERE id = ?').run('Z:\\nope\\music', library.id);
    await svc.refreshStatus();
    volume.serial = 'BBBB0002';
    await remap.autoRemapOffline();
    expect(svc.isOnline(library.id)).toBe(false);
    expect(svc.status.get(library.id).remapHint).toBe(REMAP_HINT.NO_MATCH);
  });
});
