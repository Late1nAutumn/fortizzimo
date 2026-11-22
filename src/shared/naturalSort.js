const NATURAL_PAD = 10;

// Key that sorts strings "naturally" (digit runs compared numerically).
export function naturalKey(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\d+/g, (d) => d.replace(/^0+(?=\d)/, '').padStart(NATURAL_PAD, '0'));
}

export function naturalCompare(a, b) {
  const ka = naturalKey(a);
  const kb = naturalKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}
