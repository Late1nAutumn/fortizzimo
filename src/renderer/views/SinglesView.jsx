import './SinglesView.css';
import { CH } from '../../shared/channels.js';
import { MODAL } from '../../shared/constants/index.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { trackCount } from '../util/format.js';
import TrackTable from '../components/TrackTable.jsx';

// Singles (library standard S-SGL-1/2): tracks without ALBUM.
// They are kept out of Albums; each can still get its own cover and category.
export default function SinglesView() {
  const version = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const openModal = useUiStore((s) => s.openModal);
  const { data } = useFetch(CH.BROWSE_SINGLES, { libraryId: filter }, [version, filter]);
  const tracks = data || [];
  const header = (
    <div className="view-header singles-view-header">
      <h1 className="view-title">Singles</h1>
      <span className="muted">{tracks.length}</span>
    </div>
  );
  const menuExtra = (t, i, targets) => [
    ...(targets.length > 1 ? [] : [{ label: 'Change Cover...', onClick: () => openModal(MODAL.CHANGE_COVER, { albumId: t.albumId, title: t.title }) }]),
    {
      label: `Move to Category...${targets.length > 1 ? ` (${trackCount(targets.length)})` : ''}`,
      onClick: () => openModal(MODAL.MOVE_TO_CATEGORY, { albumIds: targets.map((n) => tracks[n].albumId) }),
    },
  ];
  return <TrackTable tracks={tracks} columns={{ artist: true, album: true }} header={header} menuExtra={menuExtra} scrollResetKey={String(filter)} />;
}
