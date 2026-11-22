import { useEffect, useState } from 'react';
import './PlayerCover.css';
import { CH } from '../../shared/channels.js';
import { invoke } from '../api/fz.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import CoverImage from './CoverImage.jsx';

const PLAYER_COVER_SIZE = 56;

// Small cover in the player bar; resolves the album's cover hash.
export default function PlayerCover({ albumId }) {
  const [hash, setHash] = useState(null);
  const version = useLibraryStore((s) => s.dataVersion);
  useEffect(() => {
    let live = true;
    if (!albumId) {
      setHash(null);
      return undefined;
    }
    invoke(CH.BROWSE_ALBUM, { albumId })
      .then((r) => live && setHash(r.album.coverHash))
      .catch(() => live && setHash(null));
    return () => {
      live = false;
    };
  }, [albumId, version]);
  return (
    <div className="player-cover">
      <CoverImage hash={hash} displaySize={PLAYER_COVER_SIZE} />
    </div>
  );
}
