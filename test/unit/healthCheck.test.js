import { describe, it, expect } from 'vitest';
import { runHealthCheck, looksGarbled, hasDiscMarker, healthReportMarkdown } from '../../src/checker/healthCheck.js';
import { HEALTH_CODE as C } from '../../src/shared/constants/index.js';

// Minimal scanned data: albums with their tracks (whole files) plus loose images.
function lib({ albums, images = [] }) {
  const files = [];
  const tracks = [];
  const rows = [];
  albums.forEach((a, i) => {
    const id = i + 1;
    rows.push({ id, title: a.title, albumArtist: a.artist || 'A', isSingle: !!a.noTag, trackCount: a.files.length, discCount: 1, coverId: a.cover ? 1 : null });
    a.files.forEach((rel, n) => {
      const tag = { tAlbum: a.noTag ? null : a.title, tTitle: 't', tArtist: 'A', tTrackNo: n + 1, ...(a.tags || {}) };
      files.push({ relPath: rel, kind: 'audio', ...tag });
      tracks.push({ albumId: id, relPath: rel, subIndex: 0, cueSheetId: null, title: a.trackTitle || 't', artist: 'A', album: a.title, discNo: null, trackNo: n + 1, year: null });
    });
  });
  for (const rel of images) files.push({ relPath: rel, kind: 'image' });
  return { root: 'X:/m', files, tracks, albums: rows, cueFiles: [], cueFileErrors: [] };
}
const codes = (r) => r.findings.map((f) => `${f.code} ${f.path}`);

describe('health check (library standard)', () => {
  it('suggests the cover file to copy, or asks for a manual pick', () => {
    const r = runHealthCheck(
      lib({
        albums: [
          { title: 'Telos', files: ['Telos/101.mp3', 'Telos/102.mp3'] },
          { title: 'Kanon', files: ['Kanon/01.flac', 'Kanon/02.flac'] },
          { title: 'Fate', files: ['Fate/01.flac', 'Fate/02.flac'] },
          { title: 'Good', files: ['Good/01.flac', 'Good/02.flac'], cover: true },
        ],
        images: ['Telos/INTIR-004~5-back.jpg', 'Telos/INTIR-004~5-cd1.jpg', 'Telos/INTIR-004~5-front.jpg', 'Kanon/booklet/book01.jpg', 'Kanon/booklet/cover.jpg', 'Fate/a01.jpg', 'Fate/b01.jpg', 'Good/cover.jpg'],
      }),
    );
    const byPath = Object.fromEntries(r.findings.filter((f) => f.code === C.COVER_NAME).map((f) => [f.path, f.suggestion]));
    expect(byPath.Telos).toEqual({ action: 'copy', from: 'INTIR-004~5-front.jpg', to: 'cover.jpg' });
    expect(byPath.Kanon).toEqual({ action: 'copy', from: 'booklet/cover.jpg', to: 'cover.jpg' });
    expect(byPath.Fate.action).toBe('manual');
    expect(byPath.Good).toBeUndefined();
    expect(codes(r).filter((c) => c.startsWith(C.NO_COVER))).toHaveLength(3);
  });

  it('only suggests a rename when the sole image is the cover (S-COV-9)', () => {
    const r = runHealthCheck(lib({ albums: [{ title: 'Solo', files: ['Solo/01.flac', 'Solo/02.flac'], cover: true }], images: ['Solo/Booklet Front.JPG'] }));
    const f = r.findings.find((x) => x.code === C.COVER_NAME);
    expect(f.suggestion).toEqual({ action: 'rename', from: 'Booklet Front.JPG', to: 'cover.jpg' });
  });

  it('flags an album mixed with stray tracks but not a folder of singles', () => {
    const r = runHealthCheck(
      lib({
        albums: [
          { title: 'OST', files: ['ost/01.mp3', 'ost/02.mp3', 'ost/03.mp3'] },
          { title: 'OST ', artist: 'B', files: ['ost/04.mp3'] },
          { title: 'S1', files: ['singles/a.mp3'] },
          { title: 'S2', files: ['singles/b.mp3'] },
        ],
      }),
    );
    expect(codes(r)).toContain(`${C.DIR_MULTI_ALBUM} ost`);
    expect(codes(r).some((c) => c.endsWith(' singles') && c.startsWith(C.DIR_MULTI_ALBUM))).toBe(false);
  });

  it('reports disc markers, untagged album folders, garbled text and WMP leftovers', () => {
    const r = runHealthCheck(
      lib({
        albums: [
          { title: 'Telos (Crèer disc)', files: ['T/101.mp3', 'T/102.mp3'], cover: true },
          { title: '01 a', noTag: true, files: ['U/01 a.mp3'] },
          { title: '02 b', noTag: true, files: ['U/02 b.mp3'] },
          { title: '½Ì¸¸', trackTitle: '½Ì¸¸', files: ['m/x.mp3'], cover: true },
        ],
        images: ['m/AlbumArtSmall.jpg', 'm/Folder.jpg'],
      }),
    );
    const c = codes(r);
    expect(c).toContain(`${C.DISC_IN_TITLE} T`);
    expect(c).toContain(`${C.NO_ALBUM} U`);
    expect(c).toContain(`${C.MOJIBAKE} m/x.mp3`);
    expect(c).toContain(`${C.COVER_WMP} m`);
    expect(r.summary[C.DISC_IN_TITLE]).toBe(1);
    expect(healthReportMarkdown(r)).toContain('## W-DISC-IN-TITLE');
  });

  it('tells garbled text from real accents', () => {
    expect(looksGarbled('Björk Guðmundsdóttir')).toBe(false);
    expect(looksGarbled('Csárdás')).toBe(false);
    expect(looksGarbled('ÏÉ½£ÆæÏÀ´«µçÊÓ¾ç')).toBe(true);
    expect(looksGarbled('\u206e教父')).toBe(true);
    expect(hasDiscMarker('Idea (Disc 2)')).toBe(true);
    expect(hasDiscMarker('Physis [Disc 02]')).toBe(true);
    expect(hasDiscMarker('Disco Elysium')).toBe(false);
  });
  it('reports video files per folder (S-GEN-5)', () => {
    const data = lib({ albums: [] });
    data.videoFiles = ['PV/a.mp4', 'PV/b.mp4', 'PV/LIVE/c.mp4'];
    const r = runHealthCheck(data);
    const v = r.findings.filter((f) => f.code === C.VIDEO_FILE);
    expect(v.map((f) => [f.path, f.items])).toEqual([['PV', ['a.mp4', 'b.mp4']], ['PV/LIVE', ['c.mp4']]]);
    expect(v[0].rule).toBe('S-GEN-5');
  });
  it('treats one-track albums like singles in a shared folder (S-SGL-1, S-DIR-3)', () => {
    const r = runHealthCheck(
      lib({
        albums: [
          { title: 'OST A', files: ['singles/a.mp3'], tags: { tTrackNo: null } },
          { title: 'OST B', files: ['singles/b.mp3'], tags: { tTrackNo: null } },
          { title: 'Full', files: ['mixed/01.mp3', 'mixed/02.mp3'] },
          { title: 'Stray', files: ['mixed/x.mp3'] },
        ],
      }),
    );
    const c = codes(r);
    expect(c).not.toContain(`${C.DIR_MULTI_ALBUM} singles`);
    expect(c).toContain(`${C.DIR_MULTI_ALBUM} mixed`);
    expect(c.some((x) => x.startsWith(C.NO_TRACKNO))).toBe(false);
    const noCover = r.findings.filter((f) => f.code === C.NO_COVER && f.path.startsWith('singles/'));
    expect(noCover.map((f) => f.message)).toEqual(['No embedded or same-name cover for this track.', 'No embedded or same-name cover for this track.']);
  });
  it('ignores DATE differences; flags only image-like long files without CUE', () => {
    const data = lib({
      albums: [
        { title: 'Anthology', files: ['An/01.flac', 'An/02.flac'] },
        { title: 'Image', files: ['Img/Image.flac'], tags: { tTitle: 'Image' } },
        { title: 'Drama', files: ['Dr/drama.flac'], tags: { tTitle: 'Episode 1' } },
      ],
    });
    data.tracks.filter((t) => t.relPath.startsWith('An/')).forEach((t, i) => (t.year = 1999 + i));
    for (const f of data.files) if (!f.relPath.startsWith('An/')) f.durationSec = 3000;
    const c = codes(runHealthCheck(data));
    expect(c.some((x) => x.startsWith(C.ALBUM_FIELD_MIXED))).toBe(false);
    expect(c).toContain(`${C.CUE_ORPHAN_AUDIO} Img/Image.flac`);
    expect(c).not.toContain(`${C.CUE_ORPHAN_AUDIO} Dr/drama.flac`);
  });
});
