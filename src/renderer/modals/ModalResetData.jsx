import { useState } from 'react';
import './ModalResetData.css';
import { CH } from '../../shared/channels.js';
import { invoke } from '../api/fz.js';
import ModalFrame from './ModalFrame.jsx';

const REMOVED = Object.freeze([
  'All libraries and their scan results',
  'Playlists and the play queue',
  'Categories and custom covers',
  'Cover thumbnails',
]);

// FR-99e: wipe everything the user added. The main process relaunches the app afterwards.
export default function ModalResetData({ onClose }) {
  const [includeSettings, setIncludeSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function reset() {
    setBusy(true);
    try {
      await invoke(CH.APP_RESET_ALL, { includeSettings });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <ModalFrame
      title="Reset All Data"
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn--danger" onClick={reset} disabled={busy}>
            {busy ? 'Resetting...' : 'Reset and Restart'}
          </button>
        </>
      }
    >
      <p>This permanently removes:</p>
      <ul className="reset-data-list">
        {REMOVED.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <label className="reset-data-option">
        <input type="checkbox" checked={includeSettings} disabled={busy} onChange={(e) => setIncludeSettings(e.target.checked)} />
        Also reset settings (theme, font, output device, volume, window behavior)
      </label>
      <p className="muted">Your music files are not touched. This cannot be undone. Fortizzimo restarts when it is done.</p>
      {error && <div className="modal-error">{error}</div>}
    </ModalFrame>
  );
}
