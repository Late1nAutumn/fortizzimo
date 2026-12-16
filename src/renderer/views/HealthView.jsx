import { useMemo, useRef, useState } from 'react';
import './HealthView.css';
import { CH } from '../../shared/channels.js';
import { HEALTH_EXPORT_FORMAT, SESSION_STATE } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';
import { useFetch } from '../hooks/useFetch.js';
import { useSessionState } from '../hooks/useSessionState.js';
import { useScrollMemory } from '../hooks/useScrollMemory.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import HealthGroup from '../components/HealthGroup.jsx';

// Library Health: warnings of docs/library-standard.md for one library (read-only).
export default function HealthView() {
  const libraries = useLibraryStore((s) => s.libraries);
  const version = useLibraryStore((s) => s.dataVersion);
  const toast = useUiStore((s) => s.toast);
  const [picked, setPicked] = useSessionState(SESSION_STATE.HEALTH_LIBRARY, null);
  const [openCodes, setOpenCodes] = useSessionState(SESSION_STATE.HEALTH_OPEN, []);
  const [nonce, setNonce] = useState(0);
  const libraryId = libraries.some((l) => l.id === picked) ? picked : libraries[0]?.id ?? null;
  const { data, error, loading, current } = useFetch(CH.HEALTH_CHECK, { libraryId }, [libraryId, version, nonce]);
  const scrollRef = useRef(null);
  useScrollMemory(scrollRef, { part: String(libraryId), ready: current && !!data });

  const groups = useMemo(() => {
    const m = new Map();
    for (const f of data?.findings || []) {
      if (!m.has(f.code)) m.set(f.code, []);
      m.get(f.code).push(f);
    }
    return [...m.entries()];
  }, [data]);

  const toggle = (code) => setOpenCodes(openCodes.includes(code) ? openCodes.filter((c) => c !== code) : [...openCodes, code]);
  const reveal = (relPath) => invoke(CH.HEALTH_REVEAL, { libraryId, relPath }).catch((e) => toast('error', e.message));
  const exportAs = (format) =>
    invoke(CH.HEALTH_EXPORT, { libraryId, format })
      .then((r) => r.path && toast('info', `Saved ${r.path}`))
      .catch((e) => toast('error', e.message));

  if (!libraryId) return <div className="view view-empty">Add a library to check it.</div>;
  const total = data?.findings.length ?? 0;
  return (
    <div className="view health-view" ref={scrollRef}>
      <div className="view-header">
        <h1 className="view-title">Library Health</h1>
        {libraries.length > 1 && (
          <select className="health-library" value={libraryId} onChange={(e) => setPicked(Number(e.target.value))}>
            {libraries.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
        <div className="health-actions">
          <button className="btn" onClick={() => setNonce(nonce + 1)} disabled={loading}>
            Check Again
          </button>
          <button className="btn" onClick={() => exportAs(HEALTH_EXPORT_FORMAT.JSON)} disabled={!data}>
            Export JSON
          </button>
          <button className="btn" onClick={() => exportAs(HEALTH_EXPORT_FORMAT.MARKDOWN)} disabled={!data}>
            Export Markdown
          </button>
        </div>
      </div>
      <p className="health-intro muted">
        Checks the last scan against the library standard (docs/library-standard.md). Nothing is changed on disk; fix the files,
        then rescan. Click a path to open it.
      </p>
      {error && <div className="view-empty">{error.message}</div>}
      {data && !error && (
        <>
          <div className="health-summary muted">{total ? `${total} findings in ${groups.length} categories` : 'No problems found.'}</div>
          {groups.map(([code, list]) => (
            <HealthGroup key={code} code={code} findings={list} open={openCodes.includes(code)} onToggle={() => toggle(code)} onReveal={reveal} />
          ))}
        </>
      )}
    </div>
  );
}
