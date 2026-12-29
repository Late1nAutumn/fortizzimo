import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import clsx from 'clsx';
import './TrackTable.css';
import { TRACK_ROW_HEIGHT, TRACK_SECTION_HEIGHT, TRACK_LIST_OVERSCAN, DND_MIME } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { usePlayerStore } from '../stores/playerStore.js';
import { queue } from '../stores/queueStore.js';
import { trackMenu, openMenu } from '../actions/menus.js';
import TrackRow from './TrackRow.jsx';
import TrackSectionRow from './TrackSectionRow.jsx';
import { useTrackSelection } from '../hooks/useTrackSelection.js';
import { setDragBadge } from '../util/dragBadge.js';
import { trackCount } from '../util/format.js';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

/**
 * Virtualized track list (NFR-5).
 * props: tracks, columns {no, artist, album, format}, menuExtra(track, i, targets) -> items (targets: selected indexes, or [i]),
 *        onPlay(i) override, reorderable + onReorder(targets, from, to), header (scrolls with list),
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
  const [dragged, setDragged] = useState([]); // indexes travelling with the drag
  const [dragOver, setDragOver] = useState(null);
  const endDrag = () => {
    setDragFrom(null);
    setDragged([]);
    setDragOver(null);
  };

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
  const dragRow = dragFrom == null ? null : rows ? rows.findIndex((r) => r.i === dragFrom) : dragFrom;
  const v = useVirtualizer({
    count: rows ? rows.length : tracks.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (n) => (rows?.[n]?.section ? TRACK_SECTION_HEIGHT : TRACK_ROW_HEIGHT),
    overscan: TRACK_LIST_OVERSCAN,
    scrollMargin: margin,
    // Keep the dragged row mounted while the list scrolls: removing a drag source mid-drag
    // leaves dragging broken on Windows (see util/dragSession.js).
    rangeExtractor: useCallback(
      (range) => {
        const out = defaultRangeExtractor(range);
        return dragRow == null || out.includes(dragRow) ? out : [...out, dragRow].sort((a, b) => a - b);
      },
      [dragRow],
    ),
  });
  const sel = useTrackSelection({
    tracks, scrollRef, bodyRef, virtualizer: v, scrollMargin: margin, resetKey: `${scrollPart}|${scrollResetKey}`,
    trackIndexOf: (n) => (rows ? (rows[n].i ?? null) : n),
  });

  const play = (i) => {
    if (onPlay) return onPlay(i);
    return queue.replace({ refs: tracks.map((t) => t.ref) }, i).catch((e) => toast('error', e.message));
  };

  return (
    <div className={clsx('track-table', className)} ref={scrollRef} {...sel.listHandlers}>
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
          const targets = sel.targetsOf(i);
          return (
            <TrackRow
              key={row.key}
              track={t}
              index={i}
              offset={row.start - margin}
              columns={columns}
              playing={currentId != null && t.id === currentId}
              selected={sel.isSelected(i)}
              dropTarget={reorderable && dragOver === i && !dragged.includes(i)}
              onClick={(e) => sel.clickRow(i, e)}
              onDoubleClick={() => play(i)}
              onPlay={() => play(i)}
              onContextMenu={(e) => {
                if (!sel.isSelected(i)) sel.selectOnly(i);
                openMenu(e, trackMenu(t, {
                  list: onPlay ? null : tracks, index: i, selection: targets.map((n) => tracks[n]),
                  extra: menuExtra ? menuExtra(t, i, targets) : [],
                }));
              }}
              onDragStart={(e) => {
                e.dataTransfer.setData(DND_MIME.TRACKS, JSON.stringify(targets.map((n) => tracks[n].ref)));
                e.dataTransfer.effectAllowed = 'copyMove';
                setDragBadge(e, targets.length > 1 ? trackCount(targets.length) : t.title);
                setDragFrom(i);
                setDragged(targets);
              }}
              onDragOver={(e) => {
                if (!reorderable || dragFrom == null) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDragOver(i);
              }}
              onDrop={() => {
                if (reorderable && dragFrom != null && !dragged.includes(i)) onReorder(dragged, dragFrom, i);
                setDragOver(null);
              }}
              onDragEnd={endDrag}
            />
          );
        })}
        {sel.box && (
          <div
            className="track-table-marquee"
            style={{ '--box-x': `${sel.box.x}px`, '--box-y': `${sel.box.y}px`, '--box-w': `${sel.box.w}px`, '--box-h': `${sel.box.h}px` }}
          />
        )}
      </div>
    </div>
  );
}
