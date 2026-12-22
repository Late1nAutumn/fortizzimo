import clsx from 'clsx';
import './AlbumCard.css';
import { useAlbumItem } from '../hooks/useAlbumItem.js';
import CoverImage from './CoverImage.jsx';
import IconPlay from '../icons/IconPlay.jsx';
import IconOffline from '../icons/IconOffline.jsx';

// Album in the cover wall. Clicks, selection and dragging come from useAlbumItem.
export default function AlbumCard({ album, size, selectedIds = null, onSelect = null }) {
  const { selected, play, handlers } = useAlbumItem(album, selectedIds, onSelect);
  return (
    <div
      className={clsx('album-card', !album.available && 'album-card--offline', selected && 'album-card--selected')}
      {...handlers}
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
