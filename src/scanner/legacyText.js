import { CJK_ENCODINGS } from '../shared/constants/index.js';
import { detect } from './encodingDetect.js';

const REPAIR_MIN_SCORE = 0.8;

function looksLatin1Mojibake(s) {
  if (!s) return false;
  let high = false;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp > 0xff) return false;
    if (cp >= 0x80) high = true;
  }
  return high;
}

function hasCjk(s) {
  return /[぀-ヿ一-鿿가-힯]/.test(s);
}

/**
 * Repair a set of tag strings that were legacy-encoded bytes decoded as Latin-1 (FR-39).
 * All fields of one file are detected together for better accuracy on short text.
 * @param {Record<string,string|null>} fields
 * @returns {{fields: Record<string,string|null>, encoding: string|null}}
 */
export function repairLegacyFields(fields) {
  const keys = Object.keys(fields).filter((k) => looksLatin1Mojibake(fields[k]));
  if (keys.length === 0) return { fields, encoding: null };

  const joined = keys.map((k) => fields[k]).join('\n');
  const buf = Buffer.from(joined, 'latin1');
  const r = detect(buf, { candidates: CJK_ENCODINGS });
  const best = r.scores[r.encoding] ?? 0;
  if (best < REPAIR_MIN_SCORE || !hasCjk(r.text)) return { fields, encoding: null };

  const parts = r.text.split('\n');
  if (parts.length !== keys.length) return { fields, encoding: null };
  const out = { ...fields };
  keys.forEach((k, i) => {
    out[k] = parts[i];
  });
  return { fields: out, encoding: r.encoding };
}
