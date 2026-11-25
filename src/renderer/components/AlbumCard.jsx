import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import './AlbumCard.css';
import { VIEW, DOUBLE_CLICK_DELAY_MS, DND_MIME } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { queue } from '../stores/queueStore.js';
import { albumMenu, openMenu } from '../actions/menus.js';
import CoverImage from './CoverImage.jsx';
import IconPlay from '../icons/IconPlay.jsx';
import IconOffline from '../icons/IconOffline.jsx';

// Single click opens the album; double click plays it (FR-60). The single-click action is
// delayed so a double click is not swallowed by navigating away. With onSelect, Ctrl / Shift
// + click selects instead. Cards can be dragged onto the category tree (FR-94c).
export default function AlbumCard({ album, size, selectedIds = null, onSelect = null }) {
  const navigate = useUiStore((s) => s.navigate);
  const toast = useUiStore((s) => s.toast);
  const clickTimer = useRef(null);
  useEffect(() => () => clearTimeout(clickTimer.current), []);

  const play = (e) => {
    e?.stopPropagation();
    clearTimeout(clickTimer.current);
    queue.replace({ albumId: album.id }, 0).catch((err) => toast('error', err.message));
  };
  const selected = !!selectedIds?.has(album.id);
  // The whole selection travels with a selected card; otherwise just this album.
  const ids = selected ? [...selectedIds] : [album.id];
  const open = (e) => {
    clearTimeout(clickTimer.current);
    if (onSelect && (e.ctrlKey || e.shiftKey || e.metaKey)) {
      onSelect(album, e);
      return;
    }
    clickTimer.current = setTimeout(() => navigate(VIEW.ALBUM_DETAIL, { id: album.id }), DOUBLE_CLICK_DELAY_MS);
  };
  return (
    <div
      className={clsx('album-card', !album.available && 'album-card--offline', selected && 'album-card--selected')}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(DND_MIME.ALBUMS, JSON.stringify(ids));
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={open}
      onDoubleClick={play}
      onContextMenu={(e) => openMenu(e, albumMenu(album, ids))}
      title={`${album.title}\n${album.albumArtist}`}
    >
      <div className="album-card-cover">
        <CoverImage hash={album.coverHash} displaySize={size} />
        <button className="album-card-play" onClick={play} onDoubleClick={(e) => e.stopPropagation()} title="Play">
          <IconPlay size={16} />
        </button>
        {!album.available && (
          <span className="album-card-offline" title="Library offline">
            <IconOffline size={14} />
          </span>
        )}
      </div>
      <div className="album-card-title ellipsis">{album.title}</div>
      <div className="album-card-artist ellipsis">{album.albumArtist}</div>
      <div className="album-card-meta ellipsis">
        {[album.isSingle ? 'Single' : null, album.year, `${album.trackCount} ${album.trackCount === 1 ? 'track' : 'tracks'}`]
          .filter(Boolean)
          .join(' · ')}
      </div>
    </div>
  );
}
