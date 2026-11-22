import { describe, it, expect } from 'vitest';
import iconv from 'iconv-lite';
import { detect, mojibakeScore } from '../../src/scanner/encodingDetect.js';
import { repairLegacyFields } from '../../src/scanner/legacyText.js';

const JA = 'TITLE "機動戦士ガンダム サウンドトラック"\nPERFORMER "菅野よう子"\n  TRACK 01 AUDIO\n    TITLE "君じゃなきゃダメみたい"\n';
const ZH = 'TITLE "古剑奇谭原声音乐集"\nPERFORMER "周杰伦"\n  TRACK 01 AUDIO\n    TITLE "我很忙 天净沙 寒山远黛"\n';
const TW = 'TITLE "周杰倫 我很忙"\nPERFORMER "周杰倫"\n  TRACK 01 AUDIO\n    TITLE "牛仔很忙 蒲公英的約定 我不配"\n';

describe('encodingDetect', () => {
  it('detects Shift-JIS Japanese', () => {
    const r = detect(iconv.encode(JA, 'shift_jis'));
    expect(r.encoding).toBe('shift_jis');
    expect(r.text).toBe(JA);
  });

  it('detects GBK Simplified Chinese', () => {
    const r = detect(iconv.encode(ZH, 'gb18030'));
    expect(r.encoding).toBe('gb18030');
    expect(r.text).toBe(ZH);
  });

  it('detects Big5 Traditional Chinese', () => {
    const r = detect(iconv.encode(TW, 'big5'));
    expect(r.encoding).toBe('big5');
  });

  it('honors BOMs and valid UTF-8', () => {
    expect(detect(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(JA)])).encoding).toBe('utf8');
    expect(detect(Buffer.concat([Buffer.from([0xff, 0xfe]), iconv.encode(ZH, 'utf-16le')])).text).toBe(ZH);
    expect(detect(Buffer.from('TITLE "plain ascii"')).encoding).toBe('utf8');
    expect(detect(Buffer.from(ZH, 'utf8')).encoding).toBe('utf8');
  });

  it('scores mojibake', () => {
    expect(mojibakeScore('君じゃなきゃ')).toBe(0);
    expect(mojibakeScore(iconv.decode(iconv.encode(ZH, 'gb18030'), 'windows-1252'))).toBeGreaterThan(0.5);
  });
});

describe('legacyText', () => {
  it('repairs GBK bytes that were decoded as Latin-1', () => {
    const latin = iconv.encode('周杰伦', 'gb18030').toString('latin1');
    const album = iconv.encode('我很忙', 'gb18030').toString('latin1');
    const r = repairLegacyFields({ artist: latin, album, title: 'Track 1' });
    expect(r.fields.artist).toBe('周杰伦');
    expect(r.fields.album).toBe('我很忙');
    expect(r.fields.title).toBe('Track 1');
  });

  it('leaves genuine Latin text alone', () => {
    const r = repairLegacyFields({ artist: 'Beyoncé', title: 'Café' });
    expect(r.fields.artist).toBe('Beyoncé');
    expect(r.encoding).toBeNull();
  });
});
