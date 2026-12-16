import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import './TrackTable.css';
import { TRACK_ROW_HEIGHT, TRACK_SECTION_HEIGHT, TRACK_LIST_OVERSCAN } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { usePlayerStore } from '../stores/playerStore.js';
import { queue } from '../stores/queueStore.js';
import { trackMenu, openMenu } from '../actions/menus.js';
import TrackRow from './TrackRow.jsx';
import TrackSectionRow from './TrackSectionRow.jsx';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

/**
 * Virtualized track list (NFR-5).
 * props: tracks, columns {no, artist, album, format}, menuExtra(track, i) -> items,
 *        onPlay(i) override, reorderable + onReorder(from, to), header (scrolls with list),
 *        sectionOf(track) -> {key, label, sub} | null: inserts a header row whenever key changes
 *        (must be a stable function; not combined with reorderable)
 *        scrollPart / scrollReady / scrollResetKey: scroll position memory (see useScrollMemory)
 */
export default function TrackTable({
  tracks, columns = {}, menuExtra, onPlay, reorderable = false, onReorder, header = null, className, sectionOf,
  scrollPart = 'main', scrollReady = true, scrollResetKey = '',
}) {
  const scrollRef = useRef(null);
  useScrollMemory(scrollRef, { part: scrollPart, ready: scrollReady && tracks.length > 0, resetKey: scrollResetKey });
  const toast = useUiStore((s) => s.toast);
  const currentId = usePlayerStore((s) => s.track?.id ?? null);
  const [dragFrom, setDragFrom] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  const bodyRef = useRef(null);
  const [margin, setMargin] = useState(0);
  useLayoutEffect(() => {
    if (bodyRef.current) setMargin(bodyRef.current.offsetTop);
  });
  // Display rows: tracks, plus section headers when sectionOf is given.
  const rows = useMemo(() => {
    if (!sectionOf) return null;
    const out = [];
    let lastKey;
    tracks.forEach((t, i) => {
      const s = sectionOf(t);
      if (s && s.key !== lastKey) out.push({ section: s });
      lastKey = s?.key;
      out.push({ i });
    });
    return out;
  }, [tracks, sectionOf]);
  const v = useVirtualizer({
    count: rows ? rows.length : tracks.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (n) => (rows?.[n]?.section ? TRACK_SECTION_HEIGHT : TRACK_ROW_HEIGHT),
    overscan: TRACK_LIST_OVERSCAN,
    scrollMargin: margin,
  });

  const play = (i) => {
    if (onPlay) return onPlay(i);
    return queue.replace({ refs: tracks.map((t) => t.ref) }, i).catch((e) => toast('error', e.message));
  };

  return (
    <div className={clsx('track-table', className)} ref={scrollRef}>
      {header}
      <div className={clsx('track-table-head', columns.album && 'track-table--album')}>
        <span className="tt-col tt-lead">{columns.no ? '#' : ''}</span>
        <span className="tt-col tt-title">Title</span>
        {columns.artist !== false && <span className="tt-col tt-artist">Artist</span>}
        {columns.album && <span className="tt-col tt-album">Album</span>}
        <span className="tt-col tt-quality">Quality</span>
        <span className="tt-col tt-time">Time</span>
      </div>
      {/* Inline height/transform are runtime virtualization values. */}
      <div className="track-table-body" ref={bodyRef} style={{ height: v.getTotalSize() }}>
        {v.getVirtualItems().map((row) => {
          const r = rows ? rows[row.index] : { i: row.index };
          if (r.section) {
            return <TrackSectionRow key={row.key} label={r.section.label} sub={r.section.sub} coverHash={r.section.coverHash} offset={row.start - margin} />;
          }
          const i = r.i;
          const t = tracks[i];
          return (
            <TrackRow
              key={row.key}
              track={t}
              index={i}
              offset={row.start - margin}
              columns={columns}
              playing={currentId != null && t.id === currentId}
              dropTarget={reorderable && dragOver === i && dragFrom !== i}
              draggable={reorderable}
              onDoubleClick={() => play(i)}
              onPlay={() => play(i)}
              onContextMenu={(e) => openMenu(e, trackMenu(t, { list: onPlay ? null : tracks, index: i, extra: menuExtra ? menuExtra(t, i) : [] }))}
              onDragStart={() => setDragFrom(i)}
              onDragOver={(e) => {
                if (!reorderable) return;
                e.preventDefault();
                setDragOver(i);
              }}
              onDrop={() => {
                if (reorderable && dragFrom != null && dragFrom !== i) onReorder(dragFrom, i);
                setDragFrom(null);
                setDragOver(null);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setDragOver(null);
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
