import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';

// Scroll positions for this session, keyed by "<view scope>|<part>". Views unmount on navigation,
// so the position lives here instead of in component state.
const positions = new Map(); // key -> {top, resetKey}

// Provided by ViewHost: identifies the current view entry (view + params).
export const ScrollScopeContext = createContext('');

/**
 * Remembers and restores the scrollTop of `ref.current`.
 * part:     distinguishes several scroll areas (or sub-pages) of one view
 * ready:    restore only once the content has its final height (data loaded, layout measured)
 * resetKey: when it changes (sort, filter), the list jumps to the top instead of restoring
 */
export function useScrollMemory(ref, { part = 'main', ready = true, resetKey = '' } = {}) {
  const scope = useContext(ScrollScopeContext);
  const key = `${scope}|${part}`;
  const st = useRef(null);
  if (!st.current) {
    const s = { key, restoredKey: null, resetKey, el: null };
    s.onScroll = () => {
      if (s.el && s.restoredKey === s.key) positions.set(s.key, { top: s.el.scrollTop, resetKey: s.resetKey });
    };
    st.current = s;
  }
  const s = st.current;
  s.key = key;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (s.restoredKey === key) {
      if (s.resetKey !== resetKey) {
        s.resetKey = resetKey;
        el.scrollTop = 0;
        positions.set(key, { top: 0, resetKey });
      }
      return;
    }
    if (!ready) return;
    const saved = positions.get(key);
    s.resetKey = resetKey;
    s.restoredKey = key;
    el.scrollTop = saved && saved.resetKey === resetKey ? saved.top : 0;
  });

  // (Re)attach the listener when the scroll element changes (e.g. after a loading placeholder).
  useEffect(() => {
    const el = ref.current;
    if (s.el === el) return;
    if (s.el) s.el.removeEventListener('scroll', s.onScroll);
    s.el = el;
    if (el) el.addEventListener('scroll', s.onScroll, { passive: true });
  });
  useEffect(
    () => () => {
      if (s.el) s.el.removeEventListener('scroll', s.onScroll);
      s.el = null;
    },
    [s],
  );
}
