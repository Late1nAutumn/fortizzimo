import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import './QueuePanel.css';
import { MODAL, QUEUE_ITEM_HEIGHT, TRACK_LIST_OVERSCAN } from '../../shared/constants/index.js';
import { useQueueStore, queue } from '../stores/queueStore.js';
import { player } from '../stores/playerStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { trackMenu, openMenu } from '../actions/menus.js';
import QueueItem from './QueueItem.jsx';
import IconTrash from '../icons/IconTrash.jsx';
import IconPlaylistAdd from '../icons/IconPlaylistAdd.jsx';
import { formatDuration } from '../util/format.js';

// Virtualized play queue (a whole library can be queued from the Tracks view).
export default function QueuePanel() {
  const items = useQueueStore((s) => s.items);
  const currentIndex = useQueueStore((s) => s.currentIndex);
  const openModal = useUiStore((s) => s.openModal);
  const [dragFrom, setDragFrom] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const scrollRef = useRef(null);
  const totalSec = useMemo(() => items.reduce((sum, it) => sum + (it.durationSec || 0), 0), [items]);
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => QUEUE_ITEM_HEIGHT,
    overscan: TRACK_LIST_OVERSCAN,
  });

  function menuFor(it, i) {
    const base = trackMenu({ ...it, id: it.trackId }, {}).filter((m) => m.label !== 'Play');
    return [
      { label: 'Play', onClick: () => player.play(i) },
      ...base,
      { label: 'Remove from Queue', danger: true, onClick: () => queue.remove([i]) },
    ];
  }

  const endDrag = () => {
    setDragFrom(null);
    setDragOver(null);
  };

  return (
    <aside className="queue-panel np-zone">
      <div className="queue-panel-header">
        <span className="queue-panel-title">Play Queue</span>
        {items.length > 0 && (
          <span className="queue-panel-count muted" title="Tracks in queue and total length">
            {items.length} {items.length === 1 ? 'track' : 'tracks'} {'·'} {formatDuration(totalSec)}
          </span>
        )}
        <div className="queue-panel-actions">
          <button className="icon-btn" title="Save Queue as Playlist" disabled={!items.length} onClick={() => openModal(MODAL.PLAYLIST_NAME, { mode: 'fromQueue' })}>
            <IconPlaylistAdd />
          </button>
          <button className="icon-btn" title="Clear Queue" disabled={!items.length} onClick={() => queue.clear()}>
            <IconTrash />
          </button>
        </div>
      </div>
      <div className="queue-panel-list" ref={scrollRef}>
        {items.length === 0 && <div className="view-empty">The queue is empty. Double-click an album or track to play it.</div>}
        {/* Inline height is a runtime virtualization value. */}
        <div className="queue-panel-inner" style={{ height: v.getTotalSize() }}>
          {v.getVirtualItems().map((row) => {
            const i = row.index;
            const it = items[i];
            return (
              <QueueItem
                key={`${i}-${it.ref.relKey}-${it.ref.subIndex}`}
                item={it}
                offset={row.start}
                current={i === currentIndex}
                dropTarget={dragOver === i && dragFrom !== i}
                onPlay={() => player.play(i)}
                onContextMenu={(e) => openMenu(e, menuFor(it, i))}
                onRemove={() => queue.remove([i])}
                onDragStart={() => setDragFrom(i)}
                onDragOver={(e) => {
                  if (dragFrom == null) return; // tracks and albums dragged from elsewhere
                  e.preventDefault();
                  setDragOver(i);
                }}
                onDrop={() => {
                  if (dragFrom != null && dragFrom !== i) queue.move(dragFrom, i);
                  endDrag();
                }}
                onDragEnd={endDrag}
              />
            );
          })}
        </div>
      </div>
    </aside>
  );
}
