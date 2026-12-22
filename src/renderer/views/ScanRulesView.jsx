import { useRef } from 'react';
import clsx from 'clsx';
import './ScanRulesView.css';
import { CH } from '../../shared/channels.js';
import { SCAN_RULES_TAB, SESSION_STATE } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';
import { useSessionState } from '../hooks/useSessionState.js';
import { useScrollMemory } from '../hooks/useScrollMemory.js';
import { useUiStore } from '../stores/uiStore.js';
import { flowToMermaid } from '../content/scanFlow.js';
import ScanFlowchart from '../components/ScanFlowchart.jsx';
// The library standard is bundled verbatim, so this page always matches docs/library-standard.md.
import rulesText from '../../../docs/library-standard.md?raw';

const TABS = Object.freeze([
  { value: SCAN_RULES_TAB.RULES, label: 'Rules' },
  { value: SCAN_RULES_TAB.FLOWCHART, label: 'Flowchart' },
]);

// Scan Rules (opened from Libraries): the full library standard to copy, and the scan flowchart.
export default function ScanRulesView() {
  const toast = useUiStore((s) => s.toast);
  const [tab, setTab] = useSessionState(SESSION_STATE.SCAN_RULES_TAB, SCAN_RULES_TAB.RULES);
  const scrollRef = useRef(null);
  useScrollMemory(scrollRef, { part: tab });

  const copy = (text, what) =>
    invoke(CH.APP_COPY_TEXT, { text })
      .then(() => toast('info', `Copied ${what}`))
      .catch((e) => toast('error', e.message));
  const isRules = tab === SCAN_RULES_TAB.RULES;

  return (
    <div className="view scan-rules-view" ref={scrollRef}>
      <div className="view-header">
        <h1 className="view-title">Scan Rules</h1>
        <div className="scan-rules-tabs">
          {TABS.map((t) => (
            <button key={t.value} className={clsx('scan-rules-tab', tab === t.value && 'scan-rules-tab--active')} onClick={() => setTab(t.value)}>
              {t.label}
            </button>
          ))}
        </div>
        {isRules ? (
          <button className="btn btn--primary scan-rules-copy" onClick={() => copy(rulesText, 'the library standard')}>
            Copy All
          </button>
        ) : (
          <button className="btn btn--primary scan-rules-copy" onClick={() => copy(flowToMermaid(), 'the flowchart as Mermaid')}>
            Copy as Mermaid
          </button>
        )}
      </div>
      <p className="scan-rules-intro muted">
        {isRules
          ? 'The library standard Fortizzimo scans against (docs/library-standard.md). Copy it to share with a person or an AI that tidies the library.'
          : 'How a scan turns folders into tracks, albums and covers. Copy it as Mermaid text to paste into an AI chat or a Markdown file.'}
      </p>
      {isRules ? <pre className="scan-rules-text">{rulesText}</pre> : <ScanFlowchart />}
    </div>
  );
}
