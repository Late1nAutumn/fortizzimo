// Text normalization for search and grouping keys.
// NFKC folds full-width ASCII and half-width katakana; lowercase; collapse whitespace.

export function normalizeText(s) {
  if (s == null) return '';
  return String(s).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function escapeLike(s) {
  return s.replace(/[\\%_]/g, (c) => '\\' + c);
}
