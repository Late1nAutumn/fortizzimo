import { useMemo } from 'react';
import './AlbumDetailView.css';
import { CH } from '../../shared/channels.js';
import { MODAL, VIEW } from '../../shared/constants/index.js';
import { summarizeQuality } from '../../shared/quality.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { queue } from '../stores/queueStore.js';
import { formatDuration } from '../util/format.js';
import TrackTable from '../components/TrackTable.jsx';
import CoverImage from '../components/CoverImage.jsx';
import IconPlay from '../icons/IconPlay.jsx';
import IconPlus from '../icons/IconPlus.jsx';
import IconPlaylist from '../icons/IconPlaylist.jsx';

const DETAIL_COVER_SIZE = 200;

// Disc headers of a multi-disc album: "Disc N", DISCSUBTITLE and the disc's own cover (S-DISC-4, §6.2).
function makeDiscSection(discCovers) {
  const covers = new Map((discCovers || []).map((d) => [d.discNo, d.coverHash]));
  return (t) => {
    const no = t.discNo || 1;
    return { key: no, label: `Disc ${no}`, sub: t.discSubtitle || null, coverHash: covers.get(no) || null };
  };
}

export default function AlbumDetailView({ params }) {
  const version = useLibraryStore((s) => s.dataVersion);
  const openModal = useUiStore((s) => s.openModal);
  const navigate = useUiStore((s) => s.navigate);
  const toast = useUiStore((s) => s.toast);
  const { data, error } = useFetch(CH.BROWSE_ALBUM, { albumId: params.id }, [params.id, version]);
  const discCovers = data?.album?.discCovers;
  const discSection = useMemo(() => makeDiscSection(discCovers), [discCovers]);
  if (error) return <div className="view view-empty">This album is no longer in the library.</div>;
  if (!data) return <div className="view" />;
  const { album, tracks } = data;
  const err = (p) => p.catch((e) => toast('error', e.message));
  const multiDisc = album.discCount > 1;

  const header = (
    <div className="album-detail-header">
      <button className="album-detail-cover" onClick={() => album.coverHash && openModal(MODAL.COVER_VIEWER, { albumId: album.id, coverHash: album.coverHash })} title="View cover">
        <CoverImage hash={album.coverHash} displaySize={DETAIL_COVER_SIZE} forceLarge />
      </button>
      <div className="album-detail-info">
        <div className="album-detail-kind">{album.isSingle ? 'Single' : 'Album'}</div>
        <h1 className="album-detail-title">{album.title}</h1>
        <button className="album-detail-artist" onClick={() => navigate(VIEW.ARTIST_DETAIL, { name: album.albumArtist })}>
          {album.albumArtist}
        </button>
        <div className="album-detail-meta muted">
          {[
            album.year,
            album.genre,
            `${album.trackCount} ${album.trackCount === 1 ? 'track' : 'tracks'}`,
            multiDisc ? `${album.discCount} discs` : null,
            formatDuration(album.totalDurationSec),
            summarizeQuality(tracks),
          ]
            .filter(Boolean)
            .join(' · ')}
          {!album.available && <span className="album-detail-offline"> - Library offline</span>}
        </div>
        <div className="album-detail-actions">
          <button className="btn btn--primary" onClick={() => err(queue.replace({ albumId: album.id }, 0))}>
            <IconPlay size={14} /> Play
          </button>
          <button className="btn" onClick={() => err(queue.append({ albumId: album.id }))}>
            <IconPlus size={14} /> Add to Queue
          </button>
          <button className="btn" onClick={() => openModal(MODAL.ADD_TO_PLAYLIST, { payload: { albumId: album.id } })}>
            <IconPlaylist size={14} /> Add to Playlist
          </button>
          <button className="btn" onClick={() => openModal(MODAL.CHANGE_COVER, { albumId: album.id, title: album.title })}>
            Change Cover
          </button>
        </div>
      </div>
    </div>
  );
  return <TrackTable tracks={tracks} columns={{ no: true }} header={header} sectionOf={multiDisc ? discSection : undefined} />;
}
