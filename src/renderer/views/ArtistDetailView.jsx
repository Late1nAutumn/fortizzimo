import './ArtistDetailView.css';
import { CH } from '../../shared/channels.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import AlbumGrid from '../components/AlbumGrid.jsx';

export default function ArtistDetailView({ params }) {
  const version = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const { data } = useFetch(CH.BROWSE_ARTIST_ALBUMS, { name: params.name, libraryId: filter }, [params.name, version, filter]);
  const albums = data || [];
  const header = (
    <div className="view-header artist-detail-header">
      <h1 className="view-title">{params.name}</h1>
      <span className="muted">{albums.length} albums</span>
    </div>
  );
  return <AlbumGrid albums={albums} header={header} scrollResetKey={String(filter)} />;
}
