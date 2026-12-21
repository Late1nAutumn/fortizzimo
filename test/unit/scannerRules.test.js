import { describe, it, expect } from 'vitest';
import iconv from 'iconv-lite';
import { splitDiscSuffix, applyCompilationRule } from '../../src/scanner/albumGrouper.js';
import { coverCandidates, discCoverCandidates, standardCovers, soleImage } from '../../src/scanner/coverPicker.js';
import { repairLegacyFields, decodeRawFields } from '../../src/scanner/legacyText.js';
import { COVER_SRC_KIND, VARIOUS_ARTISTS } from '../../src/shared/constants/index.js';

const asLatin1 = (s, enc) => iconv.encode(s, enc).toString('latin1');

describe('album grouping (FR-36a/36b)', () => {
  it('splits disc suffixes', () => {
    expect(splitDiscSuffix('Love Live! (Disc 1)')).toEqual({ base: 'Love Live!', disc: 1 });
    expect(splitDiscSuffix('OST [CD2]')).toEqual({ base: 'OST', disc: 2 });
    expect(splitDiscSuffix('Album - DISC3')).toEqual({ base: 'Album', disc: 3 });
    expect(splitDiscSuffix('Disc 1')).toBeNull();
    expect(splitDiscSuffix('Symphony 9')).toBeNull();
  });

  it('does not merge disc-suffixed titles (S-DISC-5)', () => {
    const t = [
      { album: 'X (Disc 1)', albumArtist: 'A' },
      { album: 'X (Disc 2)', albumArtist: 'A' },
    ];
    applyCompilationRule(t);
    expect(t.map((x) => [x.album, x.discNo])).toEqual([
      ['X (Disc 1)', undefined],
      ['X (Disc 2)', undefined],
    ]);
  });

  it('unifies one title with different artists as Various Artists, leaves singles alone', () => {
    const t = [
      { album: 'STEINS;GATE OST', albumArtist: 'Takeshi Abo' },
      { album: 'STEINS;GATE OST', artist: 'Jun Murakami' },
      { album: 'Other', albumArtist: 'Z' },
      { album: 'STEINS;GATE OST', albumArtist: 'Q', isSingle: true },
    ];
    applyCompilationRule(t);
    expect(t[0].albumArtist).toBe(VARIOUS_ARTISTS);
    expect(t[1].albumArtist).toBe(VARIOUS_ARTISTS);
    expect(t[2].albumArtist).toBe('Z');
    expect(t[3].albumArtist).toBe('Q');
  });
});

describe('cover choice (library standard §6)', () => {
  const imgs = (m) => (k) => (m[k] || []).map((relPath) => ({ relPath }));

  it('accepts only cover/folder/front, in that order, and ignores WMP Folder.jpg', () => {
    expect(standardCovers([{ relPath: 'a/front.png' }, { relPath: 'a/Cover.webp' }, { relPath: 'a/cover.jpg' }, { relPath: 'a/a01.jpg' }]).map((i) => i.relPath))
      .toEqual(['a/cover.jpg', 'a/Cover.webp', 'a/front.png']);
    expect(standardCovers([{ relPath: 'a/Folder.jpg' }, { relPath: 'a/AlbumArtSmall.jpg' }])).toEqual([]);
    expect(standardCovers([{ relPath: 'a/INTIR-004~5-front.jpg' }, { relPath: 'a/back.jpg' }])).toEqual([]);
  });

  it('album: folder cover, then Disc 1 cover, then embedded', () => {
    const c = coverCandidates(
      { primaryDirRel: 'Al/Disc 2', disc1DirRel: 'Al/Disc 1', firstTrackRelPath: 'Al/Disc 1/01.flac', trackRelPaths: [] },
      imgs({ al: ['Al/folder.jpg'], 'al/scans': ['Al/Scans/front.jpg'], 'al/disc 1': ['Al/Disc 1/cover.jpg'] }),
    );
    expect(c).toEqual([
      { kind: COVER_SRC_KIND.FOLDER, relPath: 'Al/folder.jpg' },
      { kind: COVER_SRC_KIND.FOLDER, relPath: 'Al/Disc 1/cover.jpg' },
      { kind: COVER_SRC_KIND.EMBEDDED, relPath: 'Al/Disc 1/01.flac' },
    ]);
  });

  it('shared directory: embedded, then same-name image; never the folder cover', () => {
    const c = coverCandidates(
      { primaryDirRel: 'misc', firstTrackRelPath: 'misc/Song A.mp3', sharedDir: true, isSingle: true, trackRelPaths: ['misc/Song A.mp3'] },
      imgs({ misc: ['misc/cover.jpg', 'misc/Song A.jpg', 'misc/Song B.jpg'] }),
    );
    expect(c).toEqual([
      { kind: COVER_SRC_KIND.EMBEDDED, relPath: 'misc/Song A.mp3' },
      { kind: COVER_SRC_KIND.FOLDER, relPath: 'misc/Song A.jpg' },
    ]);
  });

  it('shared directory: an album takes an image named after ALBUM after same-name images (S-COV-7)', () => {
    const tracks = ['imba/Nightwish - Eva.mp3', 'imba/Nightwish - Amaranth.mp3'];
    const c = coverCandidates(
      { title: 'Dark Passion Play', primaryDirRel: 'imba', firstTrackRelPath: tracks[0], sharedDir: true, isSingle: false, trackRelPaths: tracks },
      imgs({ imba: ['imba/cover.jpg', 'imba/dark passion play.PNG', 'imba/Other.jpg'] }),
    );
    expect(c.map((x) => x.relPath)).toEqual([tracks[0], 'imba/dark passion play.PNG']);
    // Characters Windows forbids are written as '_', trailing dots dropped.
    const odd = coverCandidates(
      { title: 'Fate/stay night: OST...', primaryDirRel: 'm', firstTrackRelPath: null, sharedDir: true, isSingle: false, trackRelPaths: ['m/a.mp3'] },
      imgs({ m: ['m/Fate_stay night_ OST.jpg'] }),
    );
    expect(odd.map((x) => x.relPath)).toEqual(['m/Fate_stay night_ OST.jpg']);
    // A single's title is not looked up as an album name.
    const single = coverCandidates(
      { title: 'Song', primaryDirRel: 'm', firstTrackRelPath: null, sharedDir: true, isSingle: true, trackRelPaths: ['m/x.mp3'] },
      imgs({ m: ['m/Song.jpg'] }),
    );
    expect(single).toEqual([]);
  });

  it('single alone in its folder: embedded first, then the folder cover', () => {
    const c = coverCandidates({ primaryDirRel: 's', firstTrackRelPath: 's/x.mp3', isSingle: true, trackRelPaths: ['s/x.mp3'] }, imgs({ s: ['s/cover.jpg'] }));
    expect(c.map((x) => x.kind)).toEqual([COVER_SRC_KIND.EMBEDDED, COVER_SRC_KIND.FOLDER]);
  });

  it('disc cover: disc folder cover, then embedded', () => {
    const c = discCoverCandidates({ dirRel: 'Al/CD2', firstTrackRelPath: 'Al/CD2/01.flac' }, imgs({ 'al/cd2': ['Al/CD2/cover.png', 'Al/CD2/cd2.jpg'] }));
    expect(c.map((x) => x.relPath)).toEqual(['Al/CD2/cover.png', 'Al/CD2/01.flac']);
  });

  it('sole image fallback (S-COV-9): after embedded, any name, not in shared dirs', () => {
    const al = coverCandidates(
      { primaryDirRel: 'Al', firstTrackRelPath: 'Al/01.flac', trackRelPaths: [] },
      imgs({ al: ['Al/a01.jpg'], 'al/scans': ['Al/Scans/front.jpg'] }),
    );
    expect(al.map((x) => x.relPath)).toEqual(['Al/01.flac', 'Al/a01.jpg']);
    // Two images, a WMP leftover beside it, a bmp, a standard name: no fallback / no duplicate.
    expect(soleImage([{ relPath: 'a/1.jpg' }, { relPath: 'a/2.jpg' }])).toEqual([]);
    expect(soleImage([{ relPath: 'a/1.jpg' }, { relPath: 'a/AlbumArtSmall.jpg' }, { relPath: 'a/Folder.jpg' }])).toEqual([{ relPath: 'a/1.jpg' }]);
    expect(soleImage([{ relPath: 'a/scan.bmp' }])).toEqual([]);
    expect(soleImage([{ relPath: 'a/cover.jpg' }])).toEqual([]);
    const shared = coverCandidates(
      { primaryDirRel: 'misc', firstTrackRelPath: 'misc/A.mp3', sharedDir: true, isSingle: true, trackRelPaths: ['misc/A.mp3'] },
      imgs({ misc: ['misc/x.jpg'] }),
    );
    expect(shared.map((x) => x.relPath)).toEqual(['misc/A.mp3']);
    const single = coverCandidates({ primaryDirRel: 's', firstTrackRelPath: 's/x.mp3', isSingle: true, trackRelPaths: ['s/x.mp3'] }, imgs({ s: ['s/Booklet Front.jpg'] }));
    expect(single.map((x) => x.relPath)).toEqual(['s/x.mp3', 's/Booklet Front.jpg']);
    const disc = discCoverCandidates({ dirRel: 'Al/CD2', firstTrackRelPath: 'Al/CD2/01.flac' }, imgs({ 'al/cd2': ['Al/CD2/disc2.png'] }));
    expect(disc.map((x) => x.relPath)).toEqual(['Al/CD2/01.flac', 'Al/CD2/disc2.png']);
  });

  it('puts a user override first', () => {
    const c = coverCandidates(
      { primaryDirRel: 'a', firstTrackRelPath: null, override: { kind: COVER_SRC_KIND.FOLDER, relPath: 'a/x.png' } },
      imgs({ a: ['a/cover.jpg'] }),
    );
    expect(c[0]).toMatchObject({ relPath: 'a/x.png', override: true });
  });
});

describe('mojibake repair (FR-39)', () => {
  it('repairs UTF-8 read as Latin-1 and legacy GBK / Shift-JIS', () => {
    expect(repairLegacyFields({ title: asLatin1('恋愛サーキュレーション', 'utf8') }).fields.title).toBe('恋愛サーキュレーション');
    expect(repairLegacyFields({ title: asLatin1('千与千寻 主题曲', 'gbk'), artist: asLatin1('久石让', 'gbk') }).fields).toEqual({
      title: '千与千寻 主题曲',
      artist: '久石让',
    });
    expect(repairLegacyFields({ title: asLatin1('君の知らない物語', 'shift_jis') }).fields.title).toBe('君の知らない物語');
  });

  it('leaves real accented Latin alone in strict mode', () => {
    const f = { artist: 'Björk Guðmundsdóttir', title: 'Jóga' };
    expect(repairLegacyFields(f, { strict: true }).fields).toEqual(f);
  });

  it('decodes raw RIFF INFO bytes', () => {
    expect(decodeRawFields({ INAM: Buffer.from('Plain') })).toEqual({ INAM: 'Plain' });
    expect(decodeRawFields({ INAM: Buffer.from('ゆめ', 'utf8') })).toEqual({ INAM: 'ゆめ' });
    expect(decodeRawFields({ INAM: iconv.encode('残酷な天使のテーゼ', 'shift_jis'), IART: iconv.encode('高橋洋子', 'shift_jis') })).toEqual({
      INAM: '残酷な天使のテーゼ',
      IART: '高橋洋子',
    });
  });
});
