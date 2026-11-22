import './ArtistRow.css';
import IconArtist from '../icons/IconArtist.jsx';

export default function ArtistRow({ artist, offset, onClick }) {
  return (
    <button className="artist-row" style={{ transform: `translateY(${offset}px)` }} onClick={onClick}>
      <span className="artist-row-avatar">
        <IconArtist size={14} />
      </span>
      <span className="artist-row-name ellipsis">{artist.name}</span>
      <span className="artist-row-count muted">
        {artist.albumCount} {artist.albumCount === 1 ? 'album' : 'albums'} - {artist.trackCount} tracks
      </span>
    </button>
  );
}
