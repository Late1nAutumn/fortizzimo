import { useState } from 'react';
import { VIEW } from '../../shared/constants/index.js';
import { playlists } from '../stores/playlistStore.js';
import { queue } from '../stores/queueStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { trackCount } from '../util/format.js';
import ModalFrame from './ModalFrame.jsx';

const TITLES = Object.freeze({ create: 'New Playlist', rename: 'Rename Playlist', fromQueue: 'Save Queue as Playlist' });

// mode: 'create' | 'rename' | 'fromQueue'; payload (optional) is added after creating.
export default function ModalPlaylistName({ mode, id, name = '', payload = null, onClose }) {
  const goRoot = useUiStore((s) => s.goRoot);
  const toast = useUiStore((s) => s.toast);
  const [value, setValue] = useState(name);
  const [error, setError] = useState(null);

  async function submit(e) {
    e?.preventDefault();
    const n = value.trim();
    if (!n) return;
    try {
      if (mode === 'rename') {
        await playlists.rename(id, n);
      } else if (mode === 'fromQueue') {
        const r = await queue.saveAsPlaylist(n);
        goRoot(VIEW.PLAYLIST, { id: r.playlistId });
      } else {
        const r = await playlists.create(n);
        if (payload) {
          const a = await playlists.add(r.id, payload);
          toast('info', `Added ${trackCount(a.added)} to "${n}"`);
        } else {
          goRoot(VIEW.PLAYLIST, { id: r.id });
        }
      }
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <ModalFrame
      title={TITLES[mode] || TITLES.create}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn--primary" disabled={!value.trim()} onClick={submit}>
            {mode === 'rename' ? 'Rename' : 'Create'}
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="modal-field">
        <span>Name</span>
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="Playlist name" />
      </form>
      {error && <div className="modal-error">{error}</div>}
    </ModalFrame>
  );
}
