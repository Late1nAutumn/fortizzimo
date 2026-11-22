import { useState } from 'react';
import { CH } from '../../shared/channels.js';
import { invoke } from '../api/fz.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import ModalFrame from './ModalFrame.jsx';

// FR-9..11: point a library at a new root (e.g. G:\music -> H:\music) without rescanning.
export default function ModalRemap({ library, onClose }) {
  const toast = useUiStore((s) => s.toast);
  const [root, setRoot] = useState(library.rootDisplay);
  const [verify, setVerify] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function pick() {
    const p = await invoke(CH.DIALOG_PICK_FOLDER, { defaultPath: root });
    if (p) {
      setRoot(p);
      setVerify(null);
    }
  }

  async function apply(force) {
    setBusy(true);
    setError(null);
    try {
      const r = await invoke(CH.LIBRARY_REMAP, { libraryId: library.id, newRoot: root, force });
      if (!r.ok) {
        setVerify(r.verify);
        setBusy(false);
        return;
      }
      await useLibraryStore.getState().load();
      toast('info', `Library "${library.name}" now points to ${root}`);
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <ModalFrame
      title={`Remap Path - ${library.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          {verify && !verify.passed ? (
            <button className="btn btn--danger" disabled={busy} onClick={() => apply(true)}>
              Remap Anyway
            </button>
          ) : (
            <button className="btn btn--primary" disabled={busy || !root} onClick={() => apply(false)}>
              Remap
            </button>
          )}
        </>
      }
    >
      <p className="muted">
        Use this when the drive letter or folder of this library changed. Albums, playlists and settings are kept; no rescan is needed.
      </p>
      <div className="modal-field">
        <span>New library folder</span>
        <div className="modal-inline-row">
          <input
            value={root}
            onChange={(e) => {
              setRoot(e.target.value);
              setVerify(null);
            }}
            spellCheck={false}
          />
          <button className="btn" onClick={pick}>
            Browse...
          </button>
        </div>
      </div>
      {verify && !verify.passed && (
        <div className="modal-warn">
          Only {verify.found} of {verify.sampled} sampled files were found at the new path. Remap anyway?
        </div>
      )}
      {error && <div className="modal-error">{error}</div>}
    </ModalFrame>
  );
}
