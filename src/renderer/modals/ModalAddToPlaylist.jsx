import './ModalAddToPlaylist.css';
import { MODAL } from '../../shared/constants/index.js';
import { usePlaylistStore, playlists } from '../stores/playlistStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { trackCount } from '../util/format.js';
import ModalFrame from './ModalFrame.jsx';
import IconPlaylist from '../icons/IconPlaylist.jsx';
import IconPlus from '../icons/IconPlus.jsx';

// payload: {refs} | {albumId} | {albumIds}
export default function ModalAddToPlaylist({ payload, onClose }) {
  const list = usePlaylistStore((s) => s.playlists);
  const openModal = useUiStore((s) => s.openModal);
  const toast = useUiStore((s) => s.toast);

  async function add(p) {
    try {
      const r = await playlists.add(p.id, payload);
      toast('info', `Added ${trackCount(r.added)} to "${p.name}"`);
      onClose();
    } catch (e) {
      toast('error', e.message);
    }
  }

  return (
    <ModalFrame title="Add to Playlist" onClose={onClose}>
      <div className="add-to-playlist-list">
        <button className="add-to-playlist-item" onClick={() => openModal(MODAL.PLAYLIST_NAME, { mode: 'create', payload })}>
          <IconPlus size={14} /> New Playlist...
        </button>
        {list.map((p) => (
          <button key={p.id} className="add-to-playlist-item" onClick={() => add(p)}>
            <IconPlaylist size={14} />
            <span className="ellipsis">{p.name}</span>
            <span className="muted add-to-playlist-count">{p.entryCount}</span>
          </button>
        ))}
      </div>
    </ModalFrame>
  );
}
