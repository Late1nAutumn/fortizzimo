import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { THUMB_SIZES, THUMB_WEBP_QUALITY } from '../shared/constants/index.js';
import { assertInsideDataDir } from '../main/fsGuard.js';

sharp.concurrency(1);
sharp.cache(false);

export function hashBuffer(buf) {
  return crypto.createHash('sha1').update(buf).digest('hex');
}

export function thumbRelPath(hash, size) {
  return `covers/${hash.slice(0, 2)}/${hash}_${size}.webp`;
}

/**
 * Produce 320/512 webp thumbnails from a source image buffer (FR-42).
 * @returns {{hash, thumbs: Record<number,string>, width, height}}
 */
export async function makeThumbs(srcBuf, dataDir, knownHash = null) {
  const hash = knownHash || hashBuffer(srcBuf);
  // autoOrient: photos rotated in Explorer only carry an EXIF orientation tag; apply it.
  const img = sharp(srcBuf, { failOn: 'none' }).autoOrient();
  const meta = await img.metadata();
  const dims = meta.autoOrient || meta;
  const thumbs = {};
  await fs.mkdir(path.join(dataDir, 'covers', hash.slice(0, 2)), { recursive: true });
  for (const size of THUMB_SIZES) {
    const rel = thumbRelPath(hash, size);
    const out = path.join(dataDir, ...rel.split('/'));
    assertInsideDataDir(out);
    await img
      .clone()
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: THUMB_WEBP_QUALITY })
      .toFile(out);
    thumbs[size] = rel;
  }
  return { hash, thumbs, width: dims.width ?? null, height: dims.height ?? null };
}

export async function imageSize(absPath) {
  const m = await sharp(absPath, { failOn: 'none' }).metadata();
  return { width: m.width ?? 0, height: m.height ?? 0 };
}
