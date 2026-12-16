import clsx from 'clsx';
import './HealthGroup.css';
import { HEALTH_CODE_INFO } from '../../shared/constants/index.js';
import HealthFindingRow from './HealthFindingRow.jsx';
import IconChevron from '../icons/IconChevron.jsx';

// All findings of one warning code, collapsible.
export default function HealthGroup({ code, findings, open, onToggle, onReveal }) {
  const info = HEALTH_CODE_INFO[code];
  return (
    <section className="health-group">
      <button className={clsx('health-group-head', open && 'health-group-head--open')} onClick={onToggle}>
        <IconChevron size={14} className="health-group-chevron" />
        <span className="health-group-code">{code}</span>
        <span className="health-group-title ellipsis">{info?.title}</span>
        <span className="health-group-rule muted">{info?.rule}</span>
        <span className="health-group-count">{findings.length}</span>
      </button>
      {open && (
        <div className="health-group-body">
          {findings.map((f, i) => (
            <HealthFindingRow key={`${f.path}|${f.album || ''}|${i}`} finding={f} onReveal={() => onReveal(f.path)} />
          ))}
        </div>
      )}
    </section>
  );
}
