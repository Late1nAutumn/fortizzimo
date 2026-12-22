import { useRef } from 'react';
import './LibrariesView.css';
import { CH } from '../../shared/channels.js';
import { LIBRARY_ACTION_TIP, MODAL, SCAN_MODE, VIEW } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useScanStore, scan } from '../stores/scanStore.js';
import { useUiStore } from '../stores/uiStore.js';
import LibraryCard from '../components/LibraryCard.jsx';
import IconPlus from '../icons/IconPlus.jsx';
import IconRefresh from '../icons/IconRefresh.jsx';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

export default function LibrariesView() {
  const libraries = useLibraryStore((s) => s.libraries);
  const running = useScanStore((s) => s.running);
  const openModal = useUiStore((s) => s.openModal);
  const navigate = useUiStore((s) => s.navigate);
  const toast = useUiStore((s) => s.toast);
  const err = (p) => p.catch((e) => toast('error', e.message));
  const scrollRef = useRef(null);
  useScrollMemory(scrollRef, { ready: libraries.length > 0 });

  async function addLibrary() {
    const folder = await invoke(CH.DIALOG_PICK_FOLDER, {});
    if (!folder) return;
    const r = await invoke(CH.LIBRARY_ADD, { path: folder });
    await useLibraryStore.getState().load();
    if (!r.restored) openModal(MODAL.EXCLUSIONS, { libraryId: r.library.id, scanAfter: true });
  }

  return (
    <div className="view" ref={scrollRef}>
      <div className="view-header">
        <h1 className="view-title">Libraries</h1>
        <button className="btn" title={LIBRARY_ACTION_TIP.RESCAN_ALL} disabled={running || !libraries.length} onClick={() => err(scan.start(null, SCAN_MODE.INCREMENTAL))}>
          <IconRefresh size={14} /> Rescan All
        </button>
        <button className="btn" title={LIBRARY_ACTION_TIP.RULES} onClick={() => navigate(VIEW.SCAN_RULES)}>
          Scan Rules
        </button>
        <button className="btn" title={LIBRARY_ACTION_TIP.CHECK_DRIVES} onClick={() => err(invoke(CH.LIBRARY_REFRESH_STATUS).then(() => useLibraryStore.getState().load()))}>
          Check Drives
        </button>
        <button className="btn btn--primary" title={LIBRARY_ACTION_TIP.ADD} onClick={() => err(addLibrary())}>
          <IconPlus size={14} /> Add Library
        </button>
      </div>
      {!libraries.length && (
        <div className="view-empty">
          Add one or more folders that contain your music. Fortizzimo only reads them and never changes your files.
        </div>
      )}
      <div className="libraries-view-list">
        {libraries.map((l) => (
          <LibraryCard
            key={l.id}
            library={l}
            scanning={running}
            onScan={(mode) => err(scan.start([l.id], mode))}
            onExclusions={() => openModal(MODAL.EXCLUSIONS, { libraryId: l.id })}
            onRemap={() => openModal(MODAL.REMAP, { library: l })}
            onErrors={() => navigate(VIEW.SCAN_ERRORS, { libraryId: l.id })}
            onRemove={() =>
              openModal(MODAL.CONFIRM, {
                title: 'Remove Library',
                message: `Remove "${l.name}" from Fortizzimo? Files on disk are not touched. Playlist entries from this library are kept and marked as missing; adding the same folder again restores them.`,
                confirmLabel: 'Remove',
                danger: true,
                onConfirm: () => invoke(CH.LIBRARY_REMOVE, { libraryId: l.id }).then(() => useLibraryStore.getState().load()),
              })
            }
          />
        ))}
      </div>
    </div>
  );
}
