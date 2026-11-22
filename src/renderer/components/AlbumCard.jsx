import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import './AlbumCard.css';
import { VIEW, DOUBLE_CLICK_DELAY_MS } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { queue } from '../stores/queueStore.js';
import { albumMenu, openMenu } from '../actions/menus.js';
import CoverImage from './CoverImage.jsx';
import IconPlay from '../icons/IconPlay.jsx';
import IconOffline from '../icons/IconOffline.jsx';

// Single click opens the album; double click plays it (FR-60). The single-click action is
// delayed so a double click is not swallowed by navigating away.
export default function AlbumCard({ album, size }) {
  const navigate = useUiStore((s) => s.navigate);
  const toast = useUiStore((s) => s.toast);
  const clickTimer = useRef(null);
  useEffect(() => () => clearTimeout(clickTimer.current), []);

  const play = (e) => {
    e?.stopPropagation();
    clearTimeout(clickTimer.current);
    queue.replace({ albumId: album.id }, 0).catch((err) => toast('error', err.message));
  };
  const open = () => {
    clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => navigate(VIEW.ALBUM_DETAIL, { id: album.id }), DOUBLE_CLICK_DELAY_MS);
  };
  return (
    <div
      className={clsx('album-card', !album.available && 'album-card--offline')}
      onClick={open}
      onDoubleClick={play}
      onContextMenu={(e) => openMenu(e, albumMenu(album))}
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
      <div className="album-card-artist ellipsis">
        {album.isSingle ? `Single - ${album.albumArtist}` : album.albumArtist}
        {album.year ? ` - ${album.year}` : ''}
      </div>
    </div>
  );
}
