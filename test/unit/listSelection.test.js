import { describe, it, expect } from 'vitest';
import { clickSelection, moveItems, rowsInSpan, trackKey } from '../../src/renderer/util/listSelection.js';

const keys = ['a', 'b', 'c', 'd', 'e'];
const sel = (ks, anchor = null) => ({ keys: new Set(ks), anchor });
const click = (s, i, mods) => {
  const r = clickSelection(s, keys, i, mods);
  return [[...r.keys].sort().join(''), r.anchor];
};

describe('listSelection', () => {
  it('plain, Ctrl and Shift clicks', () => {
    expect(click(sel(['a', 'b'], 'a'), 2)).toEqual(['c', 'c']);
    expect(click(sel(['a'], 'a'), 2, { ctrl: true })).toEqual(['ac', 'c']);
    expect(click(sel(['a', 'c'], 'a'), 2, { ctrl: true })).toEqual(['a', 'c']);
    expect(click(sel(['a', 'd'], 'd'), 1, { shift: true })).toEqual(['bcd', 'd']);
    expect(click(sel(['a', 'd'], 'd'), 2, { shift: true, ctrl: true })).toEqual(['acd', 'd']);
    // The anchor row left the list: start over from the clicked row.
    expect(click(sel(['x'], 'x'), 1, { shift: true })).toEqual(['b', 'b']);
  });

  it('finds the rows a box touches', () => {
    const rows = [0, 1, 2, 3].map((i) => ({ start: 100 + i * 10, end: 110 + i * 10 }));
    expect(rowsInSpan(rows, 112, 121)).toEqual([1, 2]);
    expect(rowsInSpan(rows, 110, 120)).toEqual([1]);
    expect(rowsInSpan(rows, 0, 50)).toEqual([]);
    expect(rowsInSpan(rows, 200, 300)).toEqual([]);
  });

  it('moves one or several items', () => {
    const l = [...'abcde'];
    expect(moveItems(l, [0], 0, 2).join('')).toBe('bcade');
    expect(moveItems(l, [3], 3, 1).join('')).toBe('adbce');
    expect(moveItems(l, [0, 2], 0, 3).join('')).toBe('bdace');
    expect(moveItems(l, [2, 4], 4, 1).join('')).toBe('acebd');
    expect(moveItems(l, [0, 2], 0, 2)).toBe(l);
  });

  it('keeps duplicate playlist entries apart', () => {
    const ref = { libraryId: 1, relKey: 'x', subIndex: 0 };
    expect(trackKey({ entryId: 1, ref })).not.toBe(trackKey({ entryId: 2, ref }));
    expect(trackKey({ ref })).toBe('1|0|x');
  });
});
