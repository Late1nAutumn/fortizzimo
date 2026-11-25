import { useState } from 'react';
import './ModalChangeCover.css';
import { CH } from '../../shared/channels.js';
import { invoke } from '../api/fz.js';
import { useFetch } from '../hooks/useFetch.js';
import { useUiStore } from '../stores/uiStore.js';
import ModalFrame from './ModalFrame.jsx';
import CoverChoice from '../components/CoverChoice.jsx';

// FR-41a: pick the album cover by hand from the folder images and the embedded picture.
export default function ModalChangeCover({ albumId, title, onClose }) {
  const toast = useUiStore((s) => s.toast);
  const { data, error } = useFetch(CH.COVER_CANDIDATES, { albumId }, [albumId]);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(p) {
    setBusy(true);
    try {
      const r = await p;
      if (r?.deferred) toast('info', 'The cover will be updated when the running scan finishes.');
      onClose();
    } catch (e) {
      toast('error', e.message);
      setBusy(false);
    }
  }

  const footer = (
    <>
      <button className="btn" disabled={busy || !data?.hasOverride} onClick={() => run(invoke(CH.COVER_RESET, { albumId }))}>
        Choose Automatically
      </button>
      <span className="modal-footer-spacer" />
      <button className="btn" onClick={onClose}>
        Cancel
      </button>
      <button
        className="btn btn--primary"
        disabled={busy || !picked}
        onClick={() => run(invoke(CH.COVER_SET, { albumId, kind: picked.kind, relPath: picked.relPath }))}
      >
        Use This Image
      </button>
    </>
  );

  return (
    <ModalFrame title={`Change Cover - ${title}`} onClose={onClose} footer={footer} wide>
      {error && <div className="view-empty">{error.message}</div>}
      {data && data.items.length === 0 && <div className="view-empty">No images found in this album's folder.</div>}
      {data && (
        <div className="change-cover-grid">
          {data.items.map((it) => (
            <CoverChoice key={`${it.kind}:${it.relPath}`} item={it} selected={picked === it} onSelect={() => setPicked(it)} />
          ))}
        </div>
      )}
    </ModalFrame>
  );
}
