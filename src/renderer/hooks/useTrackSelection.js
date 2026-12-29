import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MARQUEE_THRESHOLD_PX, MARQUEE_SCROLL_EDGE_PX, MARQUEE_SCROLL_MAX_PX } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { clickSelection, rowsInSpan, trackKey } from '../util/listSelection.js';

const EMPTY = Object.freeze({ keys: new Set(), anchor: null });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Multi-selection of a TrackTable: click, Ctrl / Shift + click, Ctrl+A, Esc and box selection.
 * A box starts on empty space or on the plain part of an unselected row; anything draggable
 * (a title, a selected row) starts a drag instead.
 * trackIndexOf(row): track index of a virtual row, or null for a section header.
 */
export function useTrackSelection({ tracks, scrollRef, bodyRef, virtualizer, scrollMargin, trackIndexOf, resetKey }) {
  const [selection, setSelection] = useState(EMPTY);
  const [box, setBox] = useState(null); // {x, y, w, h} in list-body coordinates
  const keys = useMemo(() => tracks.map(trackKey), [tracks]);
  useEffect(() => setSelection(EMPTY), [resetKey]);

  // Only rows still in the list count: a filter or re-scan may have removed some.
  const selected = useMemo(() => {
    const out = [];
    if (selection.keys.size) keys.forEach((k, i) => selection.keys.has(k) && out.push(i));
    return out;
  }, [keys, selection]);

  const live = useRef({});
  live.current = { keys, selection, virtualizer, scrollMargin, trackIndexOf };

  useEffect(() => {
    const onKey = (e) => {
      const ui = useUiStore.getState();
      if (ui.modal || ui.contextMenu || e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'Escape') setSelection(EMPTY);
      else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelection((s) => ({ keys: new Set(live.current.keys), anchor: s.anchor }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- box selection
  const marquee = useRef(null);
  const suppressClick = useRef(false);

  const step = useCallback(() => {
    const m = marquee.current;
    const sc = scrollRef.current;
    const body = bodyRef.current;
    if (!m?.active || !sc || !body) return;
    const view = sc.getBoundingClientRect();
    const over = m.y < view.top + MARQUEE_SCROLL_EDGE_PX
      ? m.y - (view.top + MARQUEE_SCROLL_EDGE_PX)
      : Math.max(0, m.y - (view.bottom - MARQUEE_SCROLL_EDGE_PX));
    if (over) sc.scrollTop += clamp(over / MARQUEE_SCROLL_EDGE_PX, -1, 1) * MARQUEE_SCROLL_MAX_PX;

    const origin = body.getBoundingClientRect();
    const x = clamp(m.x, view.left, view.left + sc.clientWidth) - origin.left;
    const y = clamp(m.y, view.top, view.bottom) - origin.top;
    if (x !== m.lastX || y !== m.lastY) {
      m.lastX = x;
      m.lastY = y;
      const top = Math.max(0, Math.min(y, m.startY));
      const bottom = Math.max(0, y, m.startY);
      const cur = live.current;
      const hit = rowsInSpan(cur.virtualizer.measurementsCache, top + cur.scrollMargin, bottom + cur.scrollMargin)
        .map(cur.trackIndexOf)
        .filter((i) => i != null)
        .map((i) => cur.keys[i]);
      setBox({ x: Math.min(x, m.startX), y: top, w: Math.abs(x - m.startX), h: bottom - top });
      setSelection({ keys: new Set([...m.base, ...hit]), anchor: hit[0] ?? null });
    }
    m.raf = requestAnimationFrame(step);
  }, [scrollRef, bodyRef]);

  const endMarquee = useCallback(() => {
    const m = marquee.current;
    marquee.current = null;
    if (!m?.active) return;
    cancelAnimationFrame(m.raf);
    setBox(null);
    // The click that follows the release must not change the new selection.
    suppressClick.current = true;
    setTimeout(() => {
      suppressClick.current = false;
    }, 0);
  }, []);
  useEffect(() => () => cancelAnimationFrame(marquee.current?.raf), []);

  const inList = (target) => target === scrollRef.current || !!bodyRef.current?.contains(target);

  const listHandlers = {
    onPointerDown: (e) => {
      const sc = scrollRef.current;
      if (e.button !== 0 || !inList(e.target) || e.target.closest('[draggable="true"], button')) return;
      if (e.clientX >= sc.getBoundingClientRect().left + sc.clientWidth) return; // scrollbar
      const origin = bodyRef.current.getBoundingClientRect();
      marquee.current = {
        active: false, downX: e.clientX, downY: e.clientY, x: e.clientX, y: e.clientY,
        startX: e.clientX - origin.left, startY: e.clientY - origin.top,
        base: e.ctrlKey || e.metaKey ? live.current.selection.keys : EMPTY.keys,
      };
    },
    onPointerMove: (e) => {
      const m = marquee.current;
      if (!m) return;
      if (!(e.buttons & 1)) {
        endMarquee();
        return;
      }
      m.x = e.clientX;
      m.y = e.clientY;
      if (m.active || Math.hypot(m.x - m.downX, m.y - m.downY) < MARQUEE_THRESHOLD_PX) return;
      m.active = true;
      scrollRef.current.setPointerCapture(e.pointerId);
      step();
    },
    onPointerUp: endMarquee,
    onPointerCancel: endMarquee,
    onClick: (e) => {
      if (suppressClick.current || !inList(e.target) || e.target.closest('.track-row')) return;
      setSelection(EMPTY);
    },
  };

  return {
    selected,
    isSelected: (i) => selection.keys.has(keys[i]),
    clickRow: (i, e) => {
      if (suppressClick.current) return;
      setSelection((s) => clickSelection(s, keys, i, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey }));
    },
    // Rows an action on row i applies to: the whole selection, or just i when it is outside it.
    targetsOf: (i) => (selection.keys.has(keys[i]) ? selected : [i]),
    selectOnly: (i) => setSelection({ keys: new Set([keys[i]]), anchor: keys[i] }),
    box,
    listHandlers,
  };
}
