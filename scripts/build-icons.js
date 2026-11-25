// Renders build/icons/icon.svg into build/icon.ico (exe, installer, window, tray).
// Usage: node scripts/build-icons.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const ICO_HEADER_BYTES = 6;
const ICO_ENTRY_BYTES = 16;

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'build', 'icons', 'icon.svg'));

// ICO container with PNG-compressed images (supported since Windows Vista).
function toIco(pngs) {
  const header = Buffer.alloc(ICO_HEADER_BYTES);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = ICO_HEADER_BYTES + ICO_ENTRY_BYTES * pngs.length;
  const entries = pngs.map(({ size, data }) => {
    const e = Buffer.alloc(ICO_ENTRY_BYTES);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

const pngs = [];
for (const size of ICO_SIZES) {
  const data = await sharp(svg, { density: Math.max(72, (72 * size) / 64) }).resize(size, size).png().toBuffer();
  pngs.push({ size, data });
}
fs.writeFileSync(path.join(root, 'build', 'icon.ico'), toIco(pngs));
fs.writeFileSync(path.join(root, 'build', 'icons', 'icon-256.png'), pngs[pngs.length - 1].data);
console.log('build/icon.ico written');
