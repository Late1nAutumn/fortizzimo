import fs from 'node:fs/promises';
import { CUE_FRAMES_PER_SECOND } from '../shared/constants/index.js';

const FLAC_MAGIC = 'fLaC';
const BLOCK_STREAMINFO = 0;
const BLOCK_CUESHEET = 5;
const HEADER_LEN = 4;
const CATALOG_LEN = 128;
const LEADIN_LEN = 8;
const CD_FLAG_RESERVED_LEN = 1 + 258;
const TRACK_HEADER_LEN = 36;
const INDEX_LEN = 12;
const LEAD_OUT_CD = 170;
const LEAD_OUT_NON_CD = 255;
const MAX_BLOCKS = 64;

function fmtTime(sec) {
  const totalFrames = Math.round(sec * CUE_FRAMES_PER_SECOND);
  const ff = totalFrames % CUE_FRAMES_PER_SECOND;
  const totalSec = Math.floor(totalFrames / CUE_FRAMES_PER_SECOND);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
}

// Convert a binary CUESHEET block to CUE text (FILE name is irrelevant for embedded sheets).
export function cuesheetBlockToText(buf, sampleRate) {
  let p = CATALOG_LEN + LEADIN_LEN + CD_FLAG_RESERVED_LEN;
  const nTracks = buf[p];
  p += 1;
  const lines = ['FILE "embedded" WAVE'];
  for (let i = 0; i < nTracks; i++) {
    const offset = Number(buf.readBigUInt64BE(p));
    const number = buf[p + 8];
    const nIdx = buf[p + 35];
    p += TRACK_HEADER_LEN;
    let idx01 = null;
    for (let j = 0; j < nIdx; j++) {
      const io = Number(buf.readBigUInt64BE(p));
      const inum = buf[p + 8];
      if (inum === 1) idx01 = offset + io;
      p += INDEX_LEN;
    }
    if (number === LEAD_OUT_CD || number === LEAD_OUT_NON_CD || idx01 == null) continue;
    lines.push(`  TRACK ${String(number).padStart(2, '0')} AUDIO`);
    lines.push(`    INDEX 01 ${fmtTime(idx01 / sampleRate)}`);
  }
  return lines.length > 1 ? lines.join('\n') : null;
}

// Read the FLAC metadata area only and return embedded CUE text, or null.
export async function readFlacCuesheet(absPath) {
  const fh = await fs.open(absPath, 'r');
  try {
    const head = Buffer.alloc(HEADER_LEN);
    await fh.read(head, 0, HEADER_LEN, 0);
    if (head.toString('latin1') !== FLAC_MAGIC) return null;
    let pos = HEADER_LEN;
    let sampleRate = null;
    for (let n = 0; n < MAX_BLOCKS; n++) {
      const bh = Buffer.alloc(HEADER_LEN);
      const { bytesRead } = await fh.read(bh, 0, HEADER_LEN, pos);
      if (bytesRead < HEADER_LEN) return null;
      const last = (bh[0] & 0x80) !== 0;
      const type = bh[0] & 0x7f;
      const len = bh.readUIntBE(1, 3);
      pos += HEADER_LEN;
      if (type === BLOCK_STREAMINFO) {
        const si = Buffer.alloc(len);
        await fh.read(si, 0, len, pos);
        sampleRate = (si[10] << 12) | (si[11] << 4) | (si[12] >> 4);
      } else if (type === BLOCK_CUESHEET && sampleRate) {
        const cs = Buffer.alloc(len);
        await fh.read(cs, 0, len, pos);
        return cuesheetBlockToText(cs, sampleRate);
      }
      pos += len;
      if (last) return null;
    }
    return null;
  } finally {
    await fh.close();
  }
}
