import clsx from 'clsx';
import './AlbumList.css';
import { ALBUM_LIST_COVER_SIZE } from '../../shared/constants/index.js';
import { formatDuration } from '../util/format.js';
import { useAlbumItem } from '../hooks/useAlbumItem.js';
import CoverImage from './CoverImage.jsx';
import IconOffline from '../icons/IconOffline.jsx';

// One album in the list layout; same clicks, selection and dragging as AlbumCard.
export default function AlbumListRow({ album, odd, style, selectedIds = null, onSelect = null }) {
  const { selected, handlers } = useAlbumItem(album, selectedIds, onSelect);
  return (
    <div
      className={clsx(
        'album-list-row',
        odd && 'album-list-row--odd',
        selected && 'album-list-row--selected',
        !album.available && 'album-list-row--offline',
      )}
      style={style}
      {...handlers}
    >
      <CoverImage className="album-list-cover" hash={album.coverHash} displaySize={ALBUM_LIST_COVER_SIZE} />
      <div className="al-title ellipsis">
        {album.title}
        {!album.available && <IconOffline size={12} className="album-list-offline" />}
      </div>
      <div className="al-artist ellipsis">{album.albumArtist}</div>
      <div className="al-year">{album.year || ''}</div>
      <div className="al-tracks">{album.trackCount}</div>
      <div className="al-time">{formatDuration(album.totalDurationSec)}</div>
    </div>
  );
}
