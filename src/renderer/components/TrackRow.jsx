import clsx from 'clsx';
import './TrackRow.css';
import { AVAILABILITY } from '../../shared/constants/index.js';
import { formatDuration } from '../util/format.js';
import AvailabilityBadge from './AvailabilityBadge.jsx';

export default function TrackRow({ track: t, index, offset, columns, playing, dropTarget, draggable, ...handlers }) {
  return (
    <div
      className={clsx(
        'track-row',
        columns.no && 'track-row--no',
        columns.album && 'track-row--album',
        index % 2 === 1 && 'track-row--odd',
        playing && 'track-row--playing',
        dropTarget && 'track-row--drop',
        t.availability === AVAILABILITY.OFFLINE && 'track-row--offline',
        t.availability === AVAILABILITY.MISSING && 'track-row--missing',
      )}
      style={{ transform: `translateY(${offset}px)` }}
      draggable={draggable}
      {...handlers}
    >
      {columns.no && <span className="tt-no muted">{t.trackNo ?? ''}</span>}
      <span className="tt-title ellipsis" title={t.title}>
        <AvailabilityBadge availability={t.availability} />
        <span className="ellipsis">{t.title}</span>
      </span>
      {columns.artist !== false && <span className="tt-artist ellipsis muted" title={t.artist || ''}>{t.artist}</span>}
      {columns.album && <span className="tt-album ellipsis muted" title={t.album || ''}>{t.album}</span>}
      <span className="tt-format muted">{t.isCue ? `${t.format || ''} (CUE)` : t.format}</span>
      <span className="tt-time muted">{formatDuration(t.durationSec)}</span>
    </div>
  );
}
