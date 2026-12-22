import clsx from 'clsx';
import './CategoryHeader.css';
import { CATEGORY_VIEW_MODE } from '../../shared/constants/index.js';
import { formatDuration } from '../util/format.js';
import IconPlay from '../icons/IconPlay.jsx';
import IconShuffle from '../icons/IconShuffle.jsx';
import IconQueue from '../icons/IconQueue.jsx';
import AlbumLayoutToggle from './AlbumLayoutToggle.jsx';

const MODES = Object.freeze([
  { value: CATEGORY_VIEW_MODE.ALBUMS, label: 'Albums' },
  { value: CATEGORY_VIEW_MODE.TRACKS, label: 'Tracks' },
]);

// Breadcrumb, totals, play actions and the Tracks / Albums switch (FR-94f).
export default function CategoryHeader({ path, albumCount, tracks, mode, onMode, onPlay, onShuffle, onQueue, hint }) {
  const total = tracks.reduce((a, t) => a + (t.durationSec || 0), 0);
  const crumbs = path.slice(0, -1);
  return (
    <div className="category-header">
      {crumbs.length > 0 && <div className="category-header-crumbs ellipsis">{crumbs.join(' / ')}</div>}
      <div className="view-header category-header-title">
        <h1 className="view-title">{path[path.length - 1]}</h1>
      </div>
      <div className="category-header-meta muted">
        {albumCount} {albumCount === 1 ? 'album' : 'albums'} · {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
        {formatDuration(total)}
      </div>
      <div className="category-header-actions">
        <button className="btn btn--primary" disabled={!tracks.length} onClick={onPlay}>
          <IconPlay size={14} /> Play
        </button>
        <button className="btn" disabled={!tracks.length} onClick={onShuffle}>
          <IconShuffle size={14} /> Shuffle
        </button>
        <button className="btn" disabled={!tracks.length} onClick={onQueue}>
          <IconQueue size={14} /> Add to Queue
        </button>
        <div className="category-header-modes">
          {MODES.map((m) => (
            <button
              key={m.value}
              className={clsx('category-header-mode', mode === m.value && 'category-header-mode--active')}
              onClick={() => onMode(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>
        {mode === CATEGORY_VIEW_MODE.ALBUMS && <AlbumLayoutToggle />}
      </div>
      {hint && <div className="category-header-hint muted">{hint}</div>}
    </div>
  );
}
