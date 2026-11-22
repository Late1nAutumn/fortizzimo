import { describe, it, expect } from 'vitest';
import { parseCue, parseCueTime } from '../../src/scanner/cueParser.js';

const SAMPLE = `REM GENRE Game
REM DATE 2019
TITLE "BanG Dream! Cover Collection Vol.2"
PERFORMER "Various"
FILE "BRMM-10177.flac" WAVE
  TRACK 01 AUDIO
    TITLE "君じゃなきゃダメみたい"
    PERFORMER "Poppin'Party"
    INDEX 01 00:00:00
  TRACK 02 AUDIO
    TITLE DAYS
    INDEX 00 03:56:00
    INDEX 01 03:58:15
  TRACK 03 AUDIO
    TITLE "Redo"
`;

describe('cueParser', () => {
  it('converts mm:ss:ff with 75 frames per second', () => {
    expect(parseCueTime('03:58:15')).toBeCloseTo(3 * 60 + 58 + 15 / 75, 6);
    expect(parseCueTime('bad')).toBeNull();
  });

  it('parses album fields, quoted and unquoted titles, INDEX 00/01', () => {
    const { sheet, errors } = parseCue(SAMPLE);
    expect(sheet.genre).toBe('Game');
    expect(sheet.date).toBe('2019');
    expect(sheet.title).toBe('BanG Dream! Cover Collection Vol.2');
    expect(sheet.files).toHaveLength(1);
    const t = sheet.files[0].tracks;
    expect(t).toHaveLength(2);
    expect(t[0].performer).toBe("Poppin'Party");
    expect(t[1].title).toBe('DAYS');
    expect(t[1].index00Sec).toBeCloseTo(236, 3);
    // Track 3 lacks INDEX 01 -> skipped with an error.
    expect(errors.join()).toMatch(/TRACK 3 has no INDEX 01/);
  });

  it('moves a track whose INDEX 01 follows a new FILE line (EAC gaps-appended sheets)', () => {
    const { sheet, errors } = parseCue(
      'FILE "01.flac" WAVE\n TRACK 01 AUDIO\n  INDEX 01 00:00:00\n TRACK 02 AUDIO\n  TITLE "Two"\n  INDEX 00 19:24:02\n' +
        'FILE "02.flac" WAVE\n  INDEX 01 00:00:00\n TRACK 03 AUDIO\n  INDEX 00 14:12:62\nFILE "03.flac" WAVE\n  INDEX 01 00:00:00\n',
    );
    expect(errors).toEqual([]);
    expect(sheet.files.map((f) => f.tracks.map((t) => t.number))).toEqual([[1], [2], [3]]);
    expect(sheet.files[1].tracks[0]).toMatchObject({ title: 'Two', index01Sec: 0, index00Sec: null });
  });

  it('ignores sub-commands of non-AUDIO tracks (mixed-mode CD)', () => {
    const { sheet } = parseCue(
      'TITLE "Album"\nFILE "a.bin" BINARY\n TRACK 01 MODE1/2352\n  TITLE "Data"\n  INDEX 01 00:00:00\n' +
        'FILE "b.wav" WAVE\n TRACK 02 AUDIO\n  TITLE "Song"\n  INDEX 01 00:00:00\n',
    );
    expect(sheet.title).toBe('Album');
    expect(sheet.files.flatMap((f) => f.tracks.map((t) => t.title))).toEqual(['Song']);
  });

  it('supports multiple FILE sections and unquoted file names with spaces', () => {
    const { sheet } = parseCue(
      'FILE disc one.wav WAVE\n TRACK 01 AUDIO\n  INDEX 01 00:00:00\nFILE "b.wav" WAVE\n TRACK 02 AUDIO\n  INDEX 01 00:00:00\n',
    );
    expect(sheet.files.map((f) => f.fileName)).toEqual(['disc one.wav', 'b.wav']);
    expect(sheet.files[1].tracks[0].number).toBe(2);
  });
});
