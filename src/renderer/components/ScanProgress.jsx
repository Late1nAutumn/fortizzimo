import './ScanProgress.css';
import { useScanStore, scan } from '../stores/scanStore.js';
import IconClose from '../icons/IconClose.jsx';

const PHASE_LABEL = Object.freeze({
  walk: 'Listing files',
  diff: 'Comparing',
  parse: 'Reading tags',
  remove: 'Removing',
  group: 'Grouping albums',
  covers: 'Covers',
  search: 'Indexing',
});

export default function ScanProgress() {
  const running = useScanStore((s) => s.running);
  const p = useScanStore((s) => s.progress);
  if (!running) return null;
  const label = p ? PHASE_LABEL[p.phase] || p.phase : 'Starting scan';
  const count = p && p.total ? `${p.done}/${p.total}` : p ? `${p.done}` : '';
  return (
    <div className="scan-progress" title={p?.currentDir || ''}>
      <span className="scan-progress-spinner" />
      <span className="scan-progress-text">
        {label} {count}
      </span>
      <button className="scan-progress-cancel" onClick={() => scan.cancel()} title="Cancel scan">
        <IconClose size={12} />
      </button>
    </div>
  );
}
