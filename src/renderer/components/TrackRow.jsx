import clsx from 'clsx';
import './TrackRow.css';
import { AVAILABILITY, QUALITY_TIER } from '../../shared/constants/index.js';
import { formatDuration } from '../util/format.js';
import AvailabilityBadge from './AvailabilityBadge.jsx';
import IconPlay from '../icons/IconPlay.jsx';

// Drag from the title, or from anywhere once the row is selected; the rest of an unselected
// row starts a box selection (see useTrackSelection).
export default function TrackRow({ track: t, index, offset, columns, playing, selected, dropTarget, onPlay, ...handlers }) {
  return (
    <div
      className={clsx(
        'track-row',
        columns.album && 'track-row--album',
        index % 2 === 1 && 'track-row--odd',
        playing && 'track-row--playing',
        selected && 'track-row--selected',
        dropTarget && 'track-row--drop',
        t.availability === AVAILABILITY.OFFLINE && 'track-row--offline',
        t.availability === AVAILABILITY.MISSING && 'track-row--missing',
      )}
      style={{ transform: `translateY(${offset}px)` }}
      draggable={selected}
      {...handlers}
    >
      <span className="tt-lead">
        <span className="tt-no muted">{columns.no ? (t.trackNo ?? '') : ''}</span>
        <button className="tt-play" title="Play" onClick={onPlay} onDoubleClick={(e) => e.stopPropagation()}>
          <IconPlay size={14} />
        </button>
      </span>
      <span className="tt-title ellipsis" title={t.title}>
        <AvailabilityBadge availability={t.availability} />
        <span className="ellipsis" draggable>{t.title}</span>
      </span>
      {columns.artist !== false && <span className="tt-artist ellipsis muted" title={t.artist || ''}>{t.artist}</span>}
      {columns.album && <span className="tt-album ellipsis muted" title={t.album || ''}>{t.album}</span>}
      <span
        className={clsx('tt-quality ellipsis muted', t.quality?.tier === QUALITY_TIER.HI_RES && 'tt-quality--hires')}
        title={t.quality ? `${t.quality.detail}${t.isCue ? ' · CUE' : ''}` : ''}>
        {t.quality?.label || t.format}
        {t.isCue && <span className="tt-cue">CUE</span>}
      </span>
      <span className="tt-time muted">{formatDuration(t.durationSec)}</span>
    </div>
  );
}
