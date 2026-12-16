import './HealthFindingRow.css';

// One Library Health finding: where, what, and the fix the standard suggests.
export default function HealthFindingRow({ finding, onReveal }) {
  const s = finding.suggestion;
  return (
    <div className="health-finding">
      <div className="health-finding-head">
        <button className="health-finding-path" onClick={onReveal} title="Open in Explorer">
          {finding.path || '(library root)'}
        </button>
        {finding.album && <span className="health-finding-album muted ellipsis">{finding.album}</span>}
      </div>
      <div className="health-finding-message">{finding.message}</div>
      {finding.items?.length > 0 && (
        <ul className="health-finding-items muted">
          {finding.items.map((it) => (
            <li key={it}>{it}</li>
          ))}
        </ul>
      )}
      {finding.candidates?.length > 0 && <div className="health-finding-cands muted">Images: {finding.candidates.join(', ')}</div>}
      {s && (
        <div className="health-finding-fix">
          <span className="health-finding-action">{s.action}</span>
          {s.from ? `${s.from} → ${s.to}` : s.detail}
        </div>
      )}
    </div>
  );
}
