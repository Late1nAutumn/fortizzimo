import './TracksView.css';
import { CH } from '../../shared/channels.js';
import { TRACK_SORT, SORT_DIR, SESSION_STATE } from '../../shared/constants/index.js';
import { useFetch } from '../hooks/useFetch.js';
import { useSessionState } from '../hooks/useSessionState.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import TrackTable from '../components/TrackTable.jsx';

const SORT_OPTIONS = Object.freeze([
  { value: TRACK_SORT.ARTIST, label: 'Artist' },
  { value: TRACK_SORT.TITLE, label: 'Title' },
  { value: TRACK_SORT.ALBUM, label: 'Album' },
  { value: TRACK_SORT.DURATION, label: 'Duration' },
]);

export default function TracksView() {
  const version = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const [sort, setSort] = useSessionState(SESSION_STATE.TRACK_SORT, TRACK_SORT.ARTIST);
  const { data } = useFetch(CH.BROWSE_TRACKS, { libraryId: filter, sort, dir: SORT_DIR.ASC }, [version, filter, sort]);
  const tracks = data || [];
  const header = (
    <div className="view-header tracks-view-header">
      <h1 className="view-title">Tracks</h1>
      <span className="muted">{tracks.length}</span>
      <select value={sort} onChange={(e) => setSort(e.target.value)}>
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            Sort: {o.label}
          </option>
        ))}
      </select>
    </div>
  );
  return <TrackTable tracks={tracks} columns={{ album: true }} header={header} scrollResetKey={`${filter}:${sort}`} />;
}
