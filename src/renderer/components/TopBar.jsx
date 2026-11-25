import clsx from 'clsx';
import './TopBar.css';
import { useUiStore } from '../stores/uiStore.js';
import SearchBox from './SearchBox.jsx';
import LibraryFilter from './LibraryFilter.jsx';
import ScanProgress from './ScanProgress.jsx';
import IconBack from '../icons/IconBack.jsx';
import IconForward from '../icons/IconForward.jsx';
import IconQueue from '../icons/IconQueue.jsx';
// Single source for the app icon (also used for the exe, installer and tray).
import logoUrl from '../../../build/icons/icon.svg';

export default function TopBar() {
  const canBack = useUiStore((s) => s.stack.length > 1);
  const canFwd = useUiStore((s) => s.forward.length > 0);
  const back = useUiStore((s) => s.back);
  const fwd = useUiStore((s) => s.fwd);
  const queueOpen = useUiStore((s) => s.queueOpen);
  const toggleQueue = useUiStore((s) => s.toggleQueue);

  return (
    // Custom title bar (draggable); Windows draws the caption buttons over its right end.
    <header className="topbar">
      <div className="topbar-brand">
        <img className="topbar-logo" src={logoUrl} alt="" draggable={false} />
        Fortizzimo
      </div>
      <button className="icon-btn" onClick={back} disabled={!canBack} title="Back">
        <IconBack />
      </button>
      <button className="icon-btn" onClick={fwd} disabled={!canFwd} title="Forward">
        <IconForward />
      </button>
      <SearchBox />
      <ScanProgress />
      <div className="topbar-spacer" />
      <LibraryFilter />
      <button className={clsx('icon-btn', queueOpen && 'icon-btn--active')} onClick={toggleQueue} title="Play Queue">
        <IconQueue />
      </button>
    </header>
  );
}
