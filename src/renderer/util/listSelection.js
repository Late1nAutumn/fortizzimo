// Pure helpers for multi-selection in long lists. Rows are identified by key, order by index.

/** Stable key of a track row. Playlist rows use the entry id: one track may be listed twice. */
export function trackKey(t) {
  if (t.entryId != null) return `e${t.entryId}`;
  return `${t.ref.libraryId}|${t.ref.subIndex}|${t.ref.relKey}`;
}

/** Selection after a click on row `index`. selection: {keys: Set, anchor: key | null}. */
export function clickSelection(selection, keys, index, { ctrl = false, shift = false } = {}) {
  const key = keys[index];
  const anchorIndex = shift && selection.anchor != null ? keys.indexOf(selection.anchor) : -1;
  if (anchorIndex >= 0) {
    const range = keys.slice(Math.min(anchorIndex, index), Math.max(anchorIndex, index) + 1);
    return { keys: new Set(ctrl ? [...selection.keys, ...range] : range), anchor: selection.anchor };
  }
  if (!ctrl) return { keys: new Set([key]), anchor: key };
  const next = new Set(selection.keys);
  if (!next.delete(key)) next.add(key);
  return { keys: next, anchor: key };
}

/** Indexes of the rows that overlap top..bottom. rows: sorted, contiguous [{start, end}]. */
export function rowsInSpan(rows, top, bottom) {
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].end <= top) lo = mid + 1;
    else hi = mid;
  }
  const out = [];
  for (let i = lo; i < rows.length && rows[i].start < bottom; i++) out.push(i);
  return out;
}

/**
 * Move the items at `indexes` together onto row `to`. `from` is the grabbed row: moving down
 * lands after the target, moving up lands before it. Dropping on a moved row changes nothing.
 */
export function moveItems(list, indexes, from, to) {
  const moving = new Set(indexes);
  if (moving.has(to)) return list;
  const picked = list.filter((_, i) => moving.has(i));
  const rest = list.filter((_, i) => !moving.has(i));
  rest.splice(rest.indexOf(list[to]) + (from < to ? 1 : 0), 0, ...picked);
  return rest;
}

/** Insertion gap (0..n) for a pointer at y: before the first row whose middle is below it. */
export function gapAt(rows, y) {
  const i = rows.findIndex((r) => y < (r.start + r.end) / 2);
  return i < 0 ? rows.length : i;
}

/** Move the item at `from` into insertion gap `gap` (0..n, counted before the move). */
export function moveToGap(list, from, gap) {
  const rest = list.filter((_, i) => i !== from);
  rest.splice(gap > from ? gap - 1 : gap, 0, list[from]);
  return rest;
}
