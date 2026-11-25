import { describe, it, expect } from 'vitest';
import iconv from 'iconv-lite';
import { splitDiscSuffix, applyCompilationRule } from '../../src/scanner/albumGrouper.js';
import { coverCandidates, rankLooseImages } from '../../src/scanner/coverPicker.js';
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

  it('merges disc-suffixed titles only when the unit has two or more discs', () => {
    const t = [
      { album: 'X (Disc 1)', albumArtist: 'A' },
      { album: 'X (Disc 2)', albumArtist: 'A' },
    ];
    applyCompilationRule(t);
    expect(t.map((x) => [x.album, x.discNo])).toEqual([
      ['X', 1],
      ['X', 2],
    ]);
    const one = [{ album: 'Y (Disc 2)', albumArtist: 'A' }];
    applyCompilationRule(one);
    expect(one[0].album).toBe('Y (Disc 2)');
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

describe('cover choice (FR-41)', () => {
  it('ranks a square front scan above booklet spreads and back scans', () => {
    const imgs = [
      { relPath: 'Scans/01 booklet.jpg', inSubdir: true, width: 3000, height: 1500 },
      { relPath: 'Scans/back.jpg', inSubdir: true, width: 1500, height: 1500 },
      { relPath: 'Scans/02.jpg', inSubdir: true, width: 1400, height: 1400 },
      { relPath: 'Scans/front.jpg', inSubdir: true, width: 1200, height: 1200 },
    ];
    expect(rankLooseImages(imgs).map((i) => i.relPath)).toEqual(['Scans/front.jpg', 'Scans/02.jpg', 'Scans/back.jpg', 'Scans/01 booklet.jpg']);
  });

  it('does not share folder images between albums of a shared (misc) directory', () => {
    const images = { misc: [{ relPath: 'misc/cover.jpg' }, { relPath: 'misc/Song A.jpg' }] };
    const c = coverCandidates(
      { primaryDirRel: 'misc', firstTrackRelPath: 'misc/Song A.mp3', sharedDir: true, trackRelPaths: ['misc/Song A.mp3'], title: 'A' },
      (k) => images[k] || [],
      () => [],
    );
    expect(c).toEqual([
      { kind: COVER_SRC_KIND.EMBEDDED, relPath: 'misc/Song A.mp3' },
      { kind: COVER_SRC_KIND.FOLDER, relPath: 'misc/Song A.jpg' },
    ]);
  });

  it('puts a user override first', () => {
    const c = coverCandidates(
      { primaryDirRel: 'a', firstTrackRelPath: null, override: { kind: COVER_SRC_KIND.FOLDER, relPath: 'a/x.png' } },
      () => [{ relPath: 'a/cover.jpg' }],
      () => [],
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
