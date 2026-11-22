import clsx from 'clsx';
import './QueueItem.css';
import { AVAILABILITY } from '../../shared/constants/index.js';
import { formatDuration } from '../util/format.js';
import AvailabilityBadge from './AvailabilityBadge.jsx';
import IconClose from '../icons/IconClose.jsx';

export default function QueueItem({ item, offset, current, dropTarget, onPlay, onContextMenu, onRemove, onDragStart, onDragOver, onDrop, onDragEnd }) {
  return (
    <div
      className={clsx(
        'queue-item',
        current && 'queue-item--current',
        dropTarget && 'queue-item--drop',
        item.availability !== AVAILABILITY.AVAILABLE && 'queue-item--unavailable',
      )}
      style={{ transform: `translateY(${offset}px)` }}
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      onDoubleClick={onPlay}
      onContextMenu={onContextMenu}
    >
      <div className="queue-item-text">
        <div className="queue-item-title ellipsis">
          <AvailabilityBadge availability={item.availability} />
          {item.title}
        </div>
        <div className="queue-item-sub ellipsis">{item.artist || ''}</div>
      </div>
      <span className="queue-item-time">{formatDuration(item.durationSec)}</span>
      <button className="queue-item-remove" onClick={onRemove} title="Remove">
        <IconClose size={12} />
      </button>
    </div>
  );
}
