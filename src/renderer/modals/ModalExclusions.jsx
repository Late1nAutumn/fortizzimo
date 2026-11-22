import { useEffect, useState } from 'react';
import './ModalExclusions.css';
import { CH } from '../../shared/channels.js';
import { SCAN_MODE } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { scan } from '../stores/scanStore.js';
import { useUiStore } from '../stores/uiStore.js';
import ModalFrame from './ModalFrame.jsx';
import ExclusionDirRow from '../components/ExclusionDirRow.jsx';

// FR-4: choose library subfolders to skip (e.g. "itunes"). Optionally scans afterwards.
export default function ModalExclusions({ libraryId, scanAfter = false, onClose }) {
  const lib = useLibraryStore((s) => s.libraries.find((l) => l.id === libraryId));
  const toast = useUiStore((s) => s.toast);
  const [excluded, setExcluded] = useState(new Set(lib?.exclusions || []));
  const [dir, setDir] = useState('');
  const [subdirs, setSubdirs] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke(CH.LIBRARY_LIST_SUBDIRS, { libraryId, dirRel: dir })
      .then((d) => {
        setSubdirs(d);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, [libraryId, dir]);

  function toggle(rel) {
    const next = new Set(excluded);
    if (next.has(rel)) next.delete(rel);
    else next.add(rel);
    setExcluded(next);
  }

  async function save() {
    try {
      await invoke(CH.LIBRARY_SET_EXCLUSIONS, { libraryId, relPaths: [...excluded] });
      await useLibraryStore.getState().load();
      onClose();
      if (scanAfter) await scan.start([libraryId], SCAN_MODE.INCREMENTAL);
    } catch (e) {
      toast('error', e.message);
    }
  }

  const parent = dir.includes('/') ? dir.slice(0, dir.lastIndexOf('/')) : '';
  return (
    <ModalFrame
      title={`Excluded Folders${lib ? ` - ${lib.name}` : ''}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {scanAfter ? 'Skip Scan' : 'Cancel'}
          </button>
          <button className="btn btn--primary" onClick={save}>
            {scanAfter ? 'Save and Scan' : 'Save'}
          </button>
        </>
      }
    >
      <p className="muted">Checked folders and everything inside them are ignored when scanning.</p>
      <div className="exclusions-path">
        {dir ? (
          <button className="btn" onClick={() => setDir(parent)}>
            Up
          </button>
        ) : null}
        <span className="ellipsis">{lib?.rootDisplay}{dir ? `\\${dir.replace(/\//g, '\\')}` : ''}</span>
      </div>
      {error && <div className="modal-error">{error}</div>}
      <div className="exclusions-list">
        {subdirs.map((rel) => (
          <ExclusionDirRow key={rel} rel={rel} checked={excluded.has(rel)} onToggle={() => toggle(rel)} onOpen={() => setDir(rel)} />
        ))}
        {!subdirs.length && !error && <div className="muted">No subfolders here.</div>}
      </div>
      {excluded.size > 0 && (
        <div className="exclusions-summary muted">
          Excluded: {[...excluded].join(', ')}
        </div>
      )}
    </ModalFrame>
  );
}
