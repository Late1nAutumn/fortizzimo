import { describe, it, expect } from 'vitest';
import { buildTracks } from '../../src/scanner/trackBuilder.js';
import { resolveFileRef, chooseCue } from '../../src/scanner/cueResolver.js';
import { isAlbumDir } from '../../src/scanner/albumGrouper.js';
import { VARIOUS_ARTISTS } from '../../src/shared/constants/index.js';

let nextId = 1;
function audio(relPath, tags = {}, durationSec = 300, extra = {}) {
  const dir = relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : '';
  return { id: nextId++, relPath, relKey: relPath.toLowerCase(), dirKey: dir.toLowerCase(), durationSec, tags, embeddedCue: null, ...extra };
}
function cue(relPath, text) {
  const dir = relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : '';
  return { id: nextId++, relPath, relKey: relPath.toLowerCase(), dirKey: dir.toLowerCase(), text, encodingDetected: 'utf8', encodingUsed: 'utf8' };
}
const CUE3 = (file) => `TITLE "Album X"\nPERFORMER "Band"\nFILE "${file}" WAVE\n TRACK 01 AUDIO\n  TITLE "One"\n  INDEX 01 00:00:00\n TRACK 02 AUDIO\n  TITLE "Two"\n  INDEX 01 01:00:00\n TRACK 03 AUDIO\n  TITLE "Three"\n  INDEX 01 02:30:00\n`;

describe('trackBuilder', () => {
  it('splits a CUE image into virtual tracks and hides the whole file (FR-25/28)', () => {
    const img = audio('A/img.flac', {}, 300);
    const { tracks } = buildTracks([img], [cue('A/img.cue', CUE3('img.flac'))]);
    expect(tracks.map((t) => t.subIndex)).toEqual([1, 2, 3]);
    expect(tracks.some((t) => t.subIndex === 0)).toBe(false);
    expect(tracks[1].startSec).toBe(60);
    expect(tracks[1].endSec).toBe(150);
    expect(tracks[2].endSec).toBeNull();
    expect(tracks[2].durationSec).toBe(150);
    expect(tracks[0].album).toBe('Album X');
    expect(tracks[0].albumArtist).toBe('Band');
  });

  it('resolves FILE x.wav to x.ape (AC-4)', () => {
    const img = audio('B/CDImage.ape', {}, 300);
    const { tracks, errors } = buildTracks([img], [cue('B/CDImage.cue', CUE3('CDImage.wav'))]);
    expect(tracks).toHaveLength(3);
    expect(errors.filter((e) => e.severity === 'error')).toHaveLength(0);
  });

  it('does not create a track for HTOA before INDEX 01 of track 1', () => {
    const img = audio('C/img.flac', {}, 300);
    const text = 'FILE "img.flac" WAVE\n TRACK 01 AUDIO\n  INDEX 00 00:00:00\n  INDEX 01 00:20:00\n TRACK 02 AUDIO\n  INDEX 01 01:00:00\n';
    const { tracks } = buildTracks([img], [cue('C/img.cue', text)]);
    expect(tracks[0].startSec).toBe(20);
    expect(tracks).toHaveLength(2);
  });

  it('chooses one CUE among duplicates referencing the same file (FR-29)', () => {
    const img = audio('D/img.flac', {}, 300);
    const good = cue('D/b.cue', CUE3('img.flac'));
    const bad = cue('D/a.cue', CUE3('img.flac').replace('"One"', '"Ã¥Ã£Ã¤Ã¶Ã¼Ã©"'));
    const { tracks, errors } = buildTracks([img], [bad, good]);
    expect(tracks).toHaveLength(3);
    expect(tracks[0].title).toBe('One');
    expect(errors.find((e) => e.stage === 'cue_duplicate').relPath).toBe('D/a.cue');
  });

  it('uses an embedded cuesheet when no external CUE exists (FR-30)', () => {
    const img = audio('E/img.flac', { album: 'Emb' }, 300, {
      embeddedCue: 'FILE "x" WAVE\n TRACK 01 AUDIO\n  INDEX 01 00:00:00\n TRACK 02 AUDIO\n  INDEX 01 02:00:00\n',
    });
    const { tracks } = buildTracks([img], []);
    expect(tracks.map((t) => t.subIndex)).toEqual([1, 2]);
  });

  it('makes untagged loose files singles and groups R4 folders as albums (FR-35/37)', () => {
    const lemon = audio('米津玄师+-+Lemon.flac', {});
    const loose1 = audio('Singles/song a.mp3', {});
    const loose2 = audio('Singles/song b.mp3', {});
    const n1 = audio('Some Album/01 intro.mp3', {});
    const n2 = audio('Some Album/02 outro.mp3', {});
    const { tracks } = buildTracks([lemon, loose1, loose2, n1, n2], []);
    const by = (p) => tracks.find((t) => t.relPath === p);
    expect(by('米津玄师+-+Lemon.flac').isSingle).toBe(true);
    expect(by('米津玄师+-+Lemon.flac').artist).toBe('米津玄师');
    expect(by('米津玄师+-+Lemon.flac').title).toBe('Lemon');
    expect(by('Singles/song a.mp3').groupKey).not.toBe(by('Singles/song b.mp3').groupKey);
    expect(by('Some Album/01 intro.mp3').album).toBe('Some Album');
    expect(by('Some Album/01 intro.mp3').groupKey).toBe(by('Some Album/02 outro.mp3').groupKey);
  });

  it('applies the compilation rule across CD1/CD2 (FR-36a)', () => {
    const t1 = audio('Hits/CD1/01.mp3', { album: 'Hits', artist: 'A', trackNo: 1 });
    const t2 = audio('Hits/CD2/01.mp3', { album: 'Hits', artist: 'B', trackNo: 1, discNo: 2 });
    const solo1 = audio('Solo/01.mp3', { album: 'Solo', artist: 'C', trackNo: 1 });
    const solo2 = audio('Solo/02.mp3', { album: 'Solo', artist: 'C', trackNo: 2 });
    const { tracks } = buildTracks([t1, t2, solo1, solo2], []);
    expect(tracks.find((t) => t.relPath === 'Hits/CD1/01.mp3').albumArtist).toBe(VARIOUS_ARTISTS);
    expect(tracks.find((t) => t.relPath === 'Hits/CD2/01.mp3').groupKey).toBe(tracks.find((t) => t.relPath === 'Hits/CD1/01.mp3').groupKey);
    expect(tracks.find((t) => t.relPath === 'Solo/01.mp3').albumArtist).toBeNull();
  });
});

describe('isAlbumDir', () => {
  const base = { isRoot: false, hasCue: false, parentName: 'P', parentIsRoot: false, audio: [] };
  it('R1..R4 and root restrictions', () => {
    expect(isAlbumDir({ ...base, name: 'x', hasCue: true }).reason).toBe('R1');
    expect(isAlbumDir({ ...base, name: 'CD2' })).toMatchObject({ reason: 'R2', albumNameSource: 'P' });
    expect(isAlbumDir({ ...base, name: 'Foo - Bar' }).reason).toBe('R3');
    expect(isAlbumDir({ ...base, name: 'Foo-Bar' }).isAlbum).toBe(false);
    expect(isAlbumDir({ ...base, name: 'x', audio: [{ fileName: '01 a.mp3' }, { fileName: 'b.mp3' }] }).reason).toBe('R4');
    expect(isAlbumDir({ ...base, name: 'x', audio: [{ fileName: '01 a.mp3' }] }).isAlbum).toBe(false);
    expect(isAlbumDir({ ...base, name: 'A - B', isRoot: true }).isAlbum).toBe(false);
  });
});

describe('cueResolver', () => {
  it('falls back to the single whole-file candidate and chooses by FR-29 order', () => {
    const a = { relPath: 'd/whole.flac', relKey: 'd/whole.flac', durationSec: 3000 };
    const lookup = { byKey: new Map([[a.relKey, a]]), audioInDir: (d) => (d === 'd' ? [a] : []) };
    expect(resolveFileRef('d', 'other.wav', lookup, 100)).toBe(a);
    const r = chooseCue([
      { cueRelPath: 'b.cue', mojibake: 0, allFilesResolved: true, trackCount: 10 },
      { cueRelPath: 'a.cue', mojibake: 0, allFilesResolved: true, trackCount: 12 },
      { cueRelPath: 'c.cue', mojibake: 0.9, allFilesResolved: true, trackCount: 20 },
    ]);
    expect(r.chosen.cueRelPath).toBe('a.cue');
  });
});

describe('review fixes', () => {
  it('orders untagged CD1/CD2 discs by folder name (FR-38)', () => {
    const a = audio('Opus/CD1/01 a.flac', { album: 'Opus', artist: 'X', trackNo: 1 });
    const b = audio('Opus/CD1/02 b.flac', { album: 'Opus', artist: 'X', trackNo: 2 });
    const c = audio('Opus/CD2/01 c.flac', { album: 'Opus', artist: 'X', trackNo: 1 });
    const { tracks } = buildTracks([c, a, b], []);
    const sorted = [...tracks].sort((x, y) => (x.sortKey < y.sortKey ? -1 : 1)).map((t) => t.relPath);
    expect(sorted).toEqual(['Opus/CD1/01 a.flac', 'Opus/CD1/02 b.flac', 'Opus/CD2/01 c.flac']);
  });

  it('names untitled CUE tracks "Track NN" instead of the image file name', () => {
    const img = audio('F/CDImage.flac', {}, 300);
    const text = 'FILE "CDImage.flac" WAVE\n TRACK 01 AUDIO\n  INDEX 01 00:00:00\n TRACK 02 AUDIO\n  INDEX 01 01:00:00\n';
    const { tracks } = buildTracks([img], [cue('F/CDImage.cue', text)]);
    expect(tracks.map((t) => t.title)).toEqual(['Track 01', 'Track 02']);
  });

  it('uses the library root folder name when the root itself is an album dir', () => {
    const t = audio('01 x.flac', {});
    const { tracks } = buildTracks([t], [cue('root.cue', 'TITLE "x"\n')], { rootName: 'My Album' });
    expect(tracks[0].album).toBe('My Album');
  });
});
