import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import './AlbumGrid.css';
import {
  ALBUM_CARD_WIDTH,
  ALBUM_CARD_EXTRA_HEIGHT,
  ALBUM_GRID_GAP,
  ALBUM_GRID_OVERSCAN,
} from '../../shared/constants/index.js';
import AlbumCard from './AlbumCard.jsx';
import CategoryCard from './CategoryCard.jsx';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

// Row-virtualized album wall (NFR-5). Columns follow the container width.
// selectedIds / onSelect(album, event): optional Ctrl / Shift multi-selection (Categories view).
// scrollPart / scrollReady / scrollResetKey: scroll position memory (see useScrollMemory).
// folders: optional [{ node, subcategoryCount }] shown as category cards before the albums.
export default function AlbumGrid({
  albums, folders = null, header = null, selectedIds = null, onSelect = null,
  scrollPart = 'main', scrollReady = true, scrollResetKey = '',
}) {
  const scrollRef = useRef(null);
  const innerRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [margin, setMargin] = useState(0);

  useEffect(() => {
    const el = scrollRef.current;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (innerRef.current) setMargin(innerRef.current.offsetTop);
  });

  const inner = Math.max(0, width - 2 * ALBUM_GRID_GAP);
  const cols = Math.max(1, Math.floor((inner + ALBUM_GRID_GAP) / (ALBUM_CARD_WIDTH + ALBUM_GRID_GAP)));
  const cardW = Math.max(1, Math.floor((inner - (cols - 1) * ALBUM_GRID_GAP) / cols));
  const rowH = cardW + ALBUM_CARD_EXTRA_HEIGHT + ALBUM_GRID_GAP;
  const items = folders?.length ? [...folders.map((f) => ({ folder: f })), ...albums] : albums;
  const rows = Math.ceil(items.length / cols);

  const v = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowH,
    overscan: ALBUM_GRID_OVERSCAN,
    scrollMargin: margin,
  });
  useEffect(() => v.measure(), [rowH, v]);
  // Row height depends on the measured width, so restore only after the first measurement.
  useScrollMemory(scrollRef, { part: scrollPart, ready: scrollReady && width > 0 && items.length > 0, resetKey: scrollResetKey });

  return (
    <div className="album-grid" ref={scrollRef} style={{ '--grid-gap': `${ALBUM_GRID_GAP}px` }}>
      {header}
      {/* Inline sizes/transforms are runtime virtualization values. */}
      <div
        className="album-grid-inner"
        ref={innerRef}
        style={{ height: v.getTotalSize(), '--card-w': `${cardW}px`, '--cols': cols }}
      >
        {v.getVirtualItems().map((row) => (
          <div key={row.key} className="album-grid-row" style={{ transform: `translateY(${row.start - margin}px)` }}>
            {items.slice(row.index * cols, row.index * cols + cols).map((a) =>
              a.folder ? (
                <CategoryCard key={`c${a.folder.node.id}`} node={a.folder.node} subcategoryCount={a.folder.subcategoryCount} />
              ) : (
                <AlbumCard key={a.id} album={a} size={cardW} selectedIds={selectedIds} onSelect={onSelect} />
              ),
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
