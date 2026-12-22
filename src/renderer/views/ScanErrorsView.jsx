import { useRef } from 'react';
import './ScanErrorsView.css';
import { CH } from '../../shared/channels.js';
import { LIBRARY_ACTION_TIP, SEVERITY, VIEW } from '../../shared/constants/index.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import IconHealth from '../icons/IconHealth.jsx';
import ScanErrorList from '../components/ScanErrorList.jsx';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

// FR-18: files that failed in the last scan, with CUE encoding fixes (FR-24).
export default function ScanErrorsView({ params }) {
  const version = useLibraryStore((s) => s.dataVersion);
  const navigate = useUiStore((s) => s.navigate);
  const lib = useLibraryStore((s) => s.libraries.find((l) => l.id === params.libraryId));
  const { data, current } = useFetch(CH.SCAN_GET_ERRORS, { libraryId: params.libraryId }, [params.libraryId, version]);
  const scrollRef = useRef(null);
  useScrollMemory(scrollRef, { ready: current });
  const rows = data || [];
  const errors = rows.filter((r) => r.severity === SEVERITY.ERROR);
  const infos = rows.filter((r) => r.severity !== SEVERITY.ERROR);
  return (
    <div className="view" ref={scrollRef}>
      <div className="view-header">
        <h1 className="view-title">Scan Report{lib ? ` - ${lib.name}` : ''}</h1>
        <span className="muted">
          {errors.length} errors, {infos.length} notes
        </span>
        <button
          className="btn scan-errors-health"
          title={LIBRARY_ACTION_TIP.HEALTH}
          onClick={() => navigate(VIEW.HEALTH, { libraryId: params.libraryId })}
        >
          <IconHealth size={14} /> Library Health
        </button>
      </div>
      {!rows.length && <div className="view-empty">No problems were found in the last scan.</div>}
      {errors.length > 0 && <h2 className="scan-errors-heading">Errors</h2>}
      <ScanErrorList rows={errors} libraryId={params.libraryId} />
      {infos.length > 0 && <h2 className="scan-errors-heading">Notes</h2>}
      <ScanErrorList rows={infos} libraryId={params.libraryId} />
    </div>
  );
}
