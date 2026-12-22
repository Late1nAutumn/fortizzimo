import './AlbumsView.css';
import { CH } from '../../shared/channels.js';
import { ALBUM_LAYOUT, ALBUM_SORT, SORT_DIR, SETTING, SESSION_STATE } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';
import { useFetch } from '../hooks/useFetch.js';
import { useSessionState } from '../hooks/useSessionState.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import AlbumGrid from '../components/AlbumGrid.jsx';
import AlbumList from '../components/AlbumList.jsx';
import AlbumLayoutToggle from '../components/AlbumLayoutToggle.jsx';

const SORT_OPTIONS = Object.freeze([
  { value: ALBUM_SORT.ARTIST, label: 'Artist' },
  { value: ALBUM_SORT.TITLE, label: 'Title' },
  { value: ALBUM_SORT.YEAR, label: 'Year' },
  { value: ALBUM_SORT.ADDED, label: 'Recently Added' },
]);

export default function AlbumsView() {
  const version = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const layout = useLibraryStore((s) => s.albumLayout);
  const [sort, setSort] = useSessionState(SESSION_STATE.ALBUM_SORT, ALBUM_SORT.ARTIST);
  const dir = sort === ALBUM_SORT.ADDED ? SORT_DIR.DESC : SORT_DIR.ASC;
  const { data } = useFetch(CH.BROWSE_ALBUMS, { libraryId: filter, sort, dir }, [version, filter, sort]);
  // One-track albums (loose singles, maxi-single leftovers) are left to Tracks / Artists / Search.
  const albums = (data || []).filter((a) => a.trackCount > 1);

  const header = (
    <div className="view-header albums-view-header">
      <h1 className="view-title">Albums</h1>
      <span className="muted">{albums.length}</span>
      <select
        value={sort}
        onChange={(e) => {
          setSort(e.target.value);
          invoke(CH.SETTINGS_SET, { key: SETTING.UI_ALBUM_SORT, value: e.target.value }).catch(() => {});
        }}
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            Sort: {o.label}
          </option>
        ))}
      </select>
      <AlbumLayoutToggle />
    </div>
  );
  const List = layout === ALBUM_LAYOUT.LIST ? AlbumList : AlbumGrid;
  return <List albums={albums} header={header} scrollResetKey={`${filter}:${sort}`} />;
}
