import './SearchView.css';
import { CH } from '../../shared/channels.js';
import { VIEW } from '../../shared/constants/index.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import TrackTable from '../components/TrackTable.jsx';
import AlbumCard from '../components/AlbumCard.jsx';
import ArtistChip from '../components/ArtistChip.jsx';

const SEARCH_CARD_SIZE = 150;

// Grouped search results (FR-70).
export default function SearchView({ params }) {
  const version = useLibraryStore((s) => s.dataVersion);
  const navigate = useUiStore((s) => s.navigate);
  const { data } = useFetch(CH.SEARCH_QUERY, { q: params.q }, [params.q, version]);
  const r = data || { albums: [], artists: [], tracks: [] };
  const empty = data && !r.albums.length && !r.artists.length && !r.tracks.length;

  const header = (
    <div className="search-view-header">
      <div className="view-header">
        <h1 className="view-title">Results for "{params.q}"</h1>
      </div>
      {empty && <div className="view-empty">No matches.</div>}
      {r.artists.length > 0 && (
        <section className="search-view-section">
          <h2 className="search-view-heading">Artists</h2>
          <div className="search-view-artists">
            {r.artists.map((a) => (
              <ArtistChip key={a.name} name={a.name} onClick={() => navigate(VIEW.ARTIST_DETAIL, { name: a.name })} />
            ))}
          </div>
        </section>
      )}
      {r.albums.length > 0 && (
        <section className="search-view-section">
          <h2 className="search-view-heading">Albums</h2>
          <div className="search-view-albums">
            {r.albums.map((a) => (
              <AlbumCard key={a.id} album={a} size={SEARCH_CARD_SIZE} />
            ))}
          </div>
        </section>
      )}
      {r.tracks.length > 0 && <h2 className="search-view-heading">Tracks</h2>}
    </div>
  );
  return <TrackTable tracks={r.tracks} columns={{ album: true }} header={header} />;
}
