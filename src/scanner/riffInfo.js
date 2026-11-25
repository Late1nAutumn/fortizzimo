import fs from 'node:fs/promises';

const CHUNK_HEADER_BYTES = 8;
const RIFF_HEADER_BYTES = 12;
const MAX_INFO_BYTES = 64 * 1024;
// RIFF INFO ids -> tag fields.
const INFO_FIELDS = Object.freeze({ INAM: 'title', IART: 'artist', IPRD: 'album', IGNR: 'genre' });

/**
 * Raw bytes of the RIFF LIST/INFO text fields of a WAV file, or null when there are none.
 * music-metadata decodes these as Windows-1252 and drops bytes 0x81/0x8D/0x8F/0x90/0x9D,
 * which destroys GBK / Shift-JIS text, so legacy-text repair needs the original bytes.
 * @returns {Promise<Record<string, Buffer>|null>}
 */
export async function readRiffInfo(absPath) {
  const fh = await fs.open(absPath, 'r');
  try {
    const { size } = await fh.stat();
    const head = Buffer.alloc(RIFF_HEADER_BYTES);
    await fh.read(head, 0, RIFF_HEADER_BYTES, 0);
    if (head.toString('latin1', 0, 4) !== 'RIFF' || head.toString('latin1', 8, 12) !== 'WAVE') return null;
    let pos = RIFF_HEADER_BYTES;
    const hdr = Buffer.alloc(CHUNK_HEADER_BYTES + 4);
    while (pos + CHUNK_HEADER_BYTES <= size) {
      const { bytesRead } = await fh.read(hdr, 0, hdr.length, pos);
      if (bytesRead < CHUNK_HEADER_BYTES) break;
      const id = hdr.toString('latin1', 0, 4);
      const len = hdr.readUInt32LE(4);
      if (id === 'LIST' && hdr.toString('latin1', 8, 12) === 'INFO' && len <= MAX_INFO_BYTES) {
        const body = Buffer.alloc(len - 4);
        await fh.read(body, 0, body.length, pos + CHUNK_HEADER_BYTES + 4);
        return parseInfo(body);
      }
      pos += CHUNK_HEADER_BYTES + len + (len % 2);
    }
    return null;
  } finally {
    await fh.close();
  }
}

function parseInfo(body) {
  const out = {};
  let p = 0;
  while (p + CHUNK_HEADER_BYTES <= body.length) {
    const id = body.toString('latin1', p, p + 4);
    const len = body.readUInt32LE(p + 4);
    const start = p + CHUNK_HEADER_BYTES;
    let end = Math.min(start + len, body.length);
    while (end > start && body[end - 1] === 0) end--;
    if (INFO_FIELDS[id] && end > start) out[INFO_FIELDS[id]] = body.subarray(start, end);
    p = start + len + (len % 2);
  }
  return Object.keys(out).length ? out : null;
}
