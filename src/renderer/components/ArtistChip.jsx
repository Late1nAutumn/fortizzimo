import './ArtistChip.css';
import IconArtist from '../icons/IconArtist.jsx';

export default function ArtistChip({ name, onClick }) {
  return (
    <button className="artist-chip" onClick={onClick}>
      <IconArtist size={14} />
      <span className="ellipsis">{name}</span>
    </button>
  );
}
