import iconv from 'iconv-lite';
import chardet from 'chardet';
import { CUE_CANDIDATE_ENCODINGS } from '../shared/constants/index.js';
import { SIMPLIFIED_SET, TRADITIONAL_SET, JAPANESE_KANJI_SET } from './cjkFrequency.js';

// Scoring weights (per character, normalized by non-ASCII length).
const W_FFFD = -12;
const W_PUA = -8;
const W_CONTROL = -6;
const W_HALFWIDTH_KANA = -3;
const W_KANA = 2.5;
const W_COMMON_SIMPLIFIED = 3;
const W_COMMON_TRADITIONAL = 3;
const W_COMMON_JA_KANJI = 2;
const W_OTHER_CJK = 0.2;
const W_HANGUL = 0.1;
const W_LATIN1 = -0.6;
const W_CJK_PUNCT = 1;
const W_FULLWIDTH = 1;
const CHARDET_HINT_BONUS = 0.15;
const EUC_KR_PRIOR = -0.2;

function isControl(cp) {
  return (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) || (cp >= 0x7f && cp < 0xa0);
}

function classify(cp, ch, encoding) {
  if (cp === 0xfffd) return W_FFFD;
  if (cp >= 0xe000 && cp <= 0xf8ff) return W_PUA;
  if (isControl(cp)) return W_CONTROL;
  if (cp >= 0xff61 && cp <= 0xff9f) return W_HALFWIDTH_KANA;
  if (cp >= 0x3040 && cp <= 0x30ff) return W_KANA;
  if (cp >= 0x3000 && cp <= 0x303f) return W_CJK_PUNCT;
  if (cp >= 0xff01 && cp <= 0xff5e) return W_FULLWIDTH;
  if (cp >= 0x4e00 && cp <= 0x9fff) {
    let s = W_OTHER_CJK;
    if (encoding === 'big5') {
      if (TRADITIONAL_SET.has(ch)) s = W_COMMON_TRADITIONAL;
    } else if (encoding === 'shift_jis' || encoding === 'euc-jp') {
      if (JAPANESE_KANJI_SET.has(ch) || SIMPLIFIED_SET.has(ch) || TRADITIONAL_SET.has(ch)) s = W_COMMON_JA_KANJI;
    } else if (SIMPLIFIED_SET.has(ch)) {
      s = W_COMMON_SIMPLIFIED;
    } else if (TRADITIONAL_SET.has(ch) || JAPANESE_KANJI_SET.has(ch)) {
      s = W_COMMON_JA_KANJI;
    }
    return s;
  }
  if (cp >= 0xac00 && cp <= 0xd7af) return W_HANGUL;
  if (cp >= 0x80 && cp <= 0x24f) return W_LATIN1;
  return 0;
}

export function scoreText(text, encoding) {
  let total = 0;
  let nonAscii = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80 && !isControl(cp)) continue;
    nonAscii++;
    total += classify(cp, ch, encoding);
  }
  if (nonAscii === 0) return 0;
  return total / nonAscii;
}

// Fraction of suspicious characters among non-ASCII characters (0 = clean).
export function mojibakeScore(text) {
  let bad = 0;
  let nonAscii = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80 && !isControl(cp)) continue;
    nonAscii++;
    if (
      cp === 0xfffd ||
      (cp >= 0xe000 && cp <= 0xf8ff) ||
      isControl(cp) ||
      (cp >= 0xff61 && cp <= 0xff9f) ||
      (cp >= 0x80 && cp <= 0x24f)
    ) {
      bad++;
    }
  }
  return nonAscii === 0 ? 0 : bad / nonAscii;
}

function hasBom(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return 'utf8';
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return 'utf16le';
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) return 'utf16be';
  return null;
}

function tryUtf8(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return null;
  }
}

function chardetHint(buf) {
  try {
    const r = chardet.detect(buf);
    if (!r) return null;
    const n = r.toLowerCase();
    if (n.includes('shift')) return 'shift_jis';
    if (n.includes('gb')) return 'gb18030';
    if (n.includes('big5')) return 'big5';
    if (n === 'euc-jp') return 'euc-jp';
    if (n === 'euc-kr') return 'euc-kr';
    return null;
  } catch {
    return null;
  }
}

// EUC-JP / EUC-KR double-byte characters use 0xA1-0xFE for both bytes (EUC-JP also has the
// 0x8E / 0x8F prefixes). GBK and Big5 allow lower trail bytes, so a buffer with such a pair
// cannot be EUC and that candidate is dropped (kana occupy the same code points in GB2312
// and EUC-JP, which otherwise makes GBK Japanese text look like EUC-JP).
const EUC_ENCODINGS = new Set(['euc-jp', 'euc-kr']);
export function isStructurallyEuc(buf, encoding) {
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b < 0x80) continue;
    if (encoding === 'euc-jp' && b === 0x8e) {
      if (!(buf[i + 1] >= 0xa1 && buf[i + 1] <= 0xdf)) return false;
      i++;
      continue;
    }
    if (encoding === 'euc-jp' && b === 0x8f) {
      if (!(buf[i + 1] >= 0xa1 && buf[i + 1] <= 0xfe && buf[i + 2] >= 0xa1 && buf[i + 2] <= 0xfe)) return false;
      i += 2;
      continue;
    }
    if (b < 0xa1 || b > 0xfe || !(buf[i + 1] >= 0xa1 && buf[i + 1] <= 0xfe)) return false;
    i++;
  }
  return true;
}

export function decodeWith(buf, encoding) {
  if (encoding === 'utf8') {
    const start = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf ? 3 : 0;
    return buf.subarray(start).toString('utf8');
  }
  if (encoding === 'utf16le' || encoding === 'utf16be') {
    const start = buf.length >= 2 && (buf[0] === 0xff || buf[0] === 0xfe) ? 2 : 0;
    return iconv.decode(buf.subarray(start), encoding === 'utf16le' ? 'utf-16le' : 'utf-16be');
  }
  return iconv.decode(buf, encoding);
}

// Detect the text encoding of a buffer. candidates defaults to all CUE candidates.
export function detect(buf, { candidates = CUE_CANDIDATE_ENCODINGS } = {}) {
  const bom = hasBom(buf);
  if (bom) return { encoding: bom, confidence: 1, text: decodeWith(buf, bom), scores: {} };

  const utf8 = tryUtf8(buf);
  if (utf8 != null) return { encoding: 'utf8', confidence: 1, text: utf8, scores: {} };

  const hint = chardetHint(buf);
  const scores = {};
  let best = null;
  let second = -Infinity;
  for (const enc of candidates) {
    if (EUC_ENCODINGS.has(enc) && !isStructurallyEuc(buf, enc)) {
      scores[enc] = -Infinity;
      continue;
    }
    const text = iconv.decode(buf, enc);
    let s = scoreText(text, enc);
    if (enc === hint) s += CHARDET_HINT_BONUS;
    if (enc === 'euc-kr') s += EUC_KR_PRIOR;
    scores[enc] = s;
    if (!best || s > best.score) {
      if (best) second = Math.max(second, best.score);
      best = { encoding: enc, score: s, text };
    } else {
      second = Math.max(second, s);
    }
  }
  const gap = Number.isFinite(second) ? best.score - second : best.score;
  const confidence = Math.max(0, Math.min(1, gap / 3));
  return { encoding: best.encoding, confidence, text: best.text, scores };
}
