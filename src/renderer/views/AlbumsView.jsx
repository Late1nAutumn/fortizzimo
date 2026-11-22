import { useState } from 'react';
import './AlbumsView.css';
import { CH } from '../../shared/channels.js';
import { ALBUM_SORT, SORT_DIR, SETTING, VIEW } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import AlbumGrid from '../components/AlbumGrid.jsx';

const SORT_OPTIONS = Object.freeze([
  { value: ALBUM_SORT.ARTIST, label: 'Artist' },
  { value: ALBUM_SORT.TITLE, label: 'Title' },
  { value: ALBUM_SORT.YEAR, label: 'Year' },
  { value: ALBUM_SORT.ADDED, label: 'Recently Added' },
]);

export default function AlbumsView() {
  const version = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const libraries = useLibraryStore((s) => s.libraries);
  const goRoot = useUiStore((s) => s.goRoot);
  const [sort, setSort] = useState(ALBUM_SORT.ARTIST);
  const [hideSingles, setHideSingles] = useState(false);
  const dir = sort === ALBUM_SORT.ADDED ? SORT_DIR.DESC : SORT_DIR.ASC;
  const { data } = useFetch(CH.BROWSE_ALBUMS, { libraryId: filter, sort, dir }, [version, filter, sort]);
  const albums = (data || []).filter((a) => !hideSingles || !a.isSingle);

  if (!libraries.length) {
    return (
      <div className="view">
        <div className="view-empty">
          No music library yet.
          <br />
          <button className="btn btn--primary albums-view-cta" onClick={() => goRoot(VIEW.LIBRARIES)}>
            Add a Library Folder
          </button>
        </div>
      </div>
    );
  }

  const header = (
    <div className="view-header albums-view-header">
      <h1 className="view-title">Albums</h1>
      <span className="muted">{albums.length}</span>
      <label className="albums-view-check">
        <input type="checkbox" checked={hideSingles} onChange={(e) => setHideSingles(e.target.checked)} />
        Hide singles
      </label>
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
    </div>
  );
  return <AlbumGrid albums={albums} header={header} />;
}
