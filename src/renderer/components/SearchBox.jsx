import { useEffect, useRef, useState } from 'react';
import './SearchBox.css';
import { SEARCH_DEBOUNCE_MS, VIEW } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import IconSearch from '../icons/IconSearch.jsx';
import IconClose from '../icons/IconClose.jsx';

export default function SearchBox() {
  const cur = useUiStore((s) => s.stack[s.stack.length - 1]);
  const navigate = useUiStore((s) => s.navigate);
  const back = useUiStore((s) => s.back);
  const [q, setQ] = useState(cur.view === VIEW.SEARCH ? cur.params.q : '');
  const timer = useRef(null);

  useEffect(() => {
    if (cur.view !== VIEW.SEARCH) setQ('');
  }, [cur.view]);

  function onChange(e) {
    const v = e.target.value;
    setQ(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const state = useUiStore.getState();
      const top = state.stack[state.stack.length - 1];
      if (!v.trim()) {
        if (top.view === VIEW.SEARCH) back();
        return;
      }
      if (top.view === VIEW.SEARCH) {
        // Replace the search entry instead of stacking one per keystroke.
        useUiStore.setState({ stack: [...state.stack.slice(0, -1), { view: VIEW.SEARCH, params: { q: v } }] });
      } else {
        navigate(VIEW.SEARCH, { q: v });
      }
    }, SEARCH_DEBOUNCE_MS);
  }

  function clear() {
    setQ('');
    const state = useUiStore.getState();
    if (state.stack[state.stack.length - 1].view === VIEW.SEARCH) back();
  }

  return (
    <div className="searchbox">
      <IconSearch size={14} className="searchbox-icon" />
      <input className="searchbox-input" placeholder="Search albums, artists, tracks" value={q} onChange={onChange} spellCheck={false} />
      {q && (
        <button className="searchbox-clear" onClick={clear} title="Clear">
          <IconClose size={12} />
        </button>
      )}
    </div>
  );
}
