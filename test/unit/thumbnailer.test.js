import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { setDataDir } from '../../src/main/fsGuard.js';
import { makeThumbs } from '../../src/scanner/thumbnailer.js';

describe('thumbnailer', () => {
  it('applies the EXIF orientation tag (cover rotated in Explorer)', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fz-thumb-'));
    setDataDir(dataDir);
    // 400x200 pixels stored landscape, tagged "rotate 90 degrees" (orientation 6): displays portrait.
    const src = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#808080' } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const t = await makeThumbs(src, dataDir);
    expect([t.width, t.height]).toEqual([200, 400]);
    const m = await sharp(path.join(dataDir, ...t.thumbs[320].split('/'))).metadata();
    expect(m.height).toBeGreaterThan(m.width);
  });
});
