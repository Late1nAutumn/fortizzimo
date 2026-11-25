import iconv from 'iconv-lite';
import { CJK_ENCODINGS } from '../shared/constants/index.js';
import { detect } from './encodingDetect.js';

const REPAIR_MIN_SCORE = 0.8;
// Strict mode (tag formats that are Unicode by spec): mojibake must be dense, so that
// ordinary accented Latin text ("Björk Guðmundsdóttir") is never touched.
const STRICT_MIN_HIGH_CHARS = 4;
const STRICT_MIN_HIGH_RATIO = 0.3;

const utf8Fatal = new TextDecoder('utf-8', { fatal: true });

/**
 * Bytes a mis-decoded string came from: Latin-1, or Windows-1252 (which maps 0x80-0x9F to
 * characters such as U+201A). Returns null when the string cannot be such a mis-decoding
 * or contains no 8-bit characters.
 */
function legacyBytes(s) {
  if (!s) return null;
  let high = 0;
  let latin1 = true;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x80) high++;
    if (cp > 0xff) latin1 = false;
  }
  if (!high) return null;
  if (latin1) return { buf: Buffer.from(s, 'latin1'), high };
  const buf = iconv.encode(s, 'win1252');
  return iconv.decode(buf, 'win1252') === s ? { buf, high } : null;
}

function hasCjk(s) {
  return /[぀-ヿ一-鿿가-힯]/.test(s);
}

function isDense({ high }, s) {
  return high >= STRICT_MIN_HIGH_CHARS && high / [...s].length >= STRICT_MIN_HIGH_RATIO;
}

/**
 * Repair tag strings that are legacy-encoded (GBK / Shift-JIS / Big5) or UTF-8 bytes that were
 * decoded as Latin-1 / Windows-1252 (FR-39). All fields of one file are detected together for
 * better accuracy on short text.
 * @param {Record<string,string|null>} fields
 * @param {{strict?: boolean}} opts strict: only dense mojibake (Unicode tag formats)
 * @returns {{fields: Record<string,string|null>, encoding: string|null}}
 */
export function repairLegacyFields(fields, { strict = false } = {}) {
  const items = [];
  for (const k of Object.keys(fields)) {
    const b = legacyBytes(fields[k]);
    if (b && (!strict || isDense(b, fields[k]))) items.push({ k, buf: b.buf });
  }
  if (items.length === 0) return { fields, encoding: null };

  const sep = Buffer.from('\n');
  const buf = Buffer.concat(items.flatMap((it, i) => (i ? [sep, it.buf] : [it.buf])));
  let text = null;
  let encoding = null;
  try {
    const u = utf8Fatal.decode(buf);
    if (hasCjk(u)) {
      text = u;
      encoding = 'utf8';
    }
  } catch {
    // not UTF-8
  }
  if (!text) {
    const r = detect(buf, { candidates: CJK_ENCODINGS });
    const best = r.scores[r.encoding] ?? 0;
    if (best < REPAIR_MIN_SCORE || !hasCjk(r.text)) {
      // One damaged field (bytes lost when the tag was written) can sink the joint
      // detection; fall back to repairing the fields one by one.
      if (items.length < 2) return { fields, encoding: null };
      const out = { ...fields };
      let enc = null;
      for (const it of items) {
        const one = repairLegacyFields({ [it.k]: fields[it.k] }, { strict });
        out[it.k] = one.fields[it.k];
        enc ||= one.encoding;
      }
      return { fields: out, encoding: enc };
    }
    text = r.text;
    encoding = r.encoding;
  }

  const parts = text.split('\n');
  if (parts.length !== items.length) return { fields, encoding: null };
  const out = { ...fields };
  items.forEach((it, i) => {
    out[it.k] = parts[i];
  });
  return { fields: out, encoding };
}

/**
 * Decode raw 8-bit tag fields (e.g. RIFF INFO) of one file together: UTF-8 when valid,
 * otherwise the best CJK legacy encoding, otherwise Windows-1252.
 * @param {Record<string, Buffer>} raw
 * @returns {Record<string, string>}
 */
export function decodeRawFields(raw) {
  const keys = Object.keys(raw);
  const out = {};
  const allAscii = keys.every((k) => raw[k].every((b) => b < 0x80));
  if (allAscii) {
    for (const k of keys) out[k] = raw[k].toString('latin1');
    return out;
  }
  const sep = Buffer.from('\n');
  const joined = Buffer.concat(keys.flatMap((k, i) => (i ? [sep, raw[k]] : [raw[k]])));
  try {
    utf8Fatal.decode(joined);
    for (const k of keys) out[k] = raw[k].toString('utf8');
    return out;
  } catch {
    // not UTF-8
  }
  const r = detect(joined, { candidates: CJK_ENCODINGS });
  const best = r.scores[r.encoding] ?? 0;
  const enc = best >= REPAIR_MIN_SCORE && hasCjk(r.text) ? r.encoding : 'win1252';
  for (const k of keys) out[k] = iconv.decode(raw[k], enc);
  return out;
}
