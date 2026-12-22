import { useLayoutEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import './AlbumList.css';
import { ALBUM_LIST_ROW_HEIGHT, ALBUM_LIST_COVER_SIZE, ALBUM_LIST_OVERSCAN } from '../../shared/constants/index.js';
import AlbumListRow from './AlbumListRow.jsx';
import CategoryListRow from './CategoryListRow.jsx';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

// List layout of the album views: one virtualized row per album, same props as AlbumGrid.
// folders: optional [{ node, subcategoryCount }] listed before the albums.
export default function AlbumList({
  albums, folders = null, header = null, selectedIds = null, onSelect = null,
  scrollPart = 'main', scrollReady = true, scrollResetKey = '',
}) {
  const scrollRef = useRef(null);
  const bodyRef = useRef(null);
  const [margin, setMargin] = useState(0);
  useLayoutEffect(() => {
    if (bodyRef.current) setMargin(bodyRef.current.offsetTop);
  });
  const items = folders?.length ? [...folders.map((f) => ({ folder: f })), ...albums] : albums;
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ALBUM_LIST_ROW_HEIGHT,
    overscan: ALBUM_LIST_OVERSCAN,
    scrollMargin: margin,
  });
  useScrollMemory(scrollRef, { part: `${scrollPart}:list`, ready: scrollReady && items.length > 0, resetKey: scrollResetKey });

  return (
    <div
      className="album-list"
      ref={scrollRef}
      style={{ '--al-row-h': `${ALBUM_LIST_ROW_HEIGHT}px`, '--al-cover': `${ALBUM_LIST_COVER_SIZE}px` }}
    >
      {header}
      <div className="album-list-head">
        <span />
        <span>Album</span>
        <span>Album Artist</span>
        <span>Year</span>
        <span>Tracks</span>
        <span className="al-time">Time</span>
      </div>
      {/* Inline height / transforms are runtime virtualization values. */}
      <div className="album-list-body" ref={bodyRef} style={{ height: v.getTotalSize() }}>
        {v.getVirtualItems().map((row) => {
          const it = items[row.index];
          const style = { transform: `translateY(${row.start - margin}px)` };
          const odd = row.index % 2 === 1;
          return it.folder ? (
            <CategoryListRow key={`c${it.folder.node.id}`} node={it.folder.node} subcategoryCount={it.folder.subcategoryCount} odd={odd} style={style} />
          ) : (
            <AlbumListRow key={it.id} album={it} odd={odd} style={style} selectedIds={selectedIds} onSelect={onSelect} />
          );
        })}
      </div>
    </div>
  );
}
