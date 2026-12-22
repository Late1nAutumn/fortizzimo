import clsx from 'clsx';
import './LibraryCard.css';
import { LIBRARY_ACTION_TIP, LIBRARY_STATUS, REMAP_HINT, ROOT_MODE, SCAN_MODE } from '../../shared/constants/index.js';
import { formatDate } from '../util/format.js';
import IconLibrary from '../icons/IconLibrary.jsx';
import IconOffline from '../icons/IconOffline.jsx';

const HINT_TEXT = Object.freeze({
  [REMAP_HINT.NO_MATCH]: 'The drive was not found. Connect it, or use Remap Path if the files moved.',
  [REMAP_HINT.MULTIPLE_MATCHES]: 'Several drives look identical; choose the right one with Remap Path.',
  [REMAP_HINT.PATH_MISSING]: 'The drive is connected but the folder was not found on it.',
  [REMAP_HINT.VERIFY_FAILED]: 'The drive was found but the files do not match; use Remap Path to confirm.',
  [REMAP_HINT.HELPER_UNAVAILABLE]: 'Automatic drive detection is unavailable; use Remap Path.',
});

export default function LibraryCard({ library: l, scanning, onScan, onExclusions, onRemap, onErrors, onRemove }) {
  const offline = l.status === LIBRARY_STATUS.OFFLINE;
  return (
    <div className={clsx('library-card', offline && 'library-card--offline')}>
      <div className="library-card-icon">{offline ? <IconOffline size={22} /> : <IconLibrary size={22} />}</div>
      <div className="library-card-body">
        <div className="library-card-title">
          <span className="ellipsis">{l.name}</span>
          <span className={clsx('library-card-status', offline && 'library-card-status--offline')}>
            {offline ? 'Library offline' : 'Online'}
          </span>
        </div>
        <div className="library-card-path ellipsis" title={l.rootDisplay}>
          {l.rootDisplay}
          {l.volumeLabel ? `  (${l.volumeLabel})` : ''}
          {l.rootMode === ROOT_MODE.APP_VOLUME ? '  - follows the app drive' : ''}
        </div>
        <div className="library-card-meta muted">
          {l.albumCount} albums - {l.trackCount} tracks - Last scan: {formatDate(l.lastScanAt)}
          {l.lastScanStatus && l.lastScanStatus !== 'done' ? ` (${l.lastScanStatus})` : ''}
          {l.exclusions.length ? ` - ${l.exclusions.length} excluded folder(s)` : ''}
        </div>
        {offline && l.remapHint && <div className="library-card-hint">{HINT_TEXT[l.remapHint]}</div>}
        <div className="library-card-actions">
          <button className="btn" disabled={offline || scanning} onClick={() => onScan(SCAN_MODE.INCREMENTAL)} title={LIBRARY_ACTION_TIP.SCAN}>
            Scan
          </button>
          <button className="btn" disabled={offline || scanning} onClick={() => onScan(SCAN_MODE.FULL)} title={LIBRARY_ACTION_TIP.FULL_RESCAN}>
            Full Rescan
          </button>
          <button className="btn" onClick={onExclusions} title={LIBRARY_ACTION_TIP.EXCLUSIONS}>
            Excluded Folders
          </button>
          <button className={clsx('btn', offline && 'btn--primary')} onClick={onRemap} title={LIBRARY_ACTION_TIP.REMAP}>
            Remap Path
          </button>
          <button className="btn" onClick={onErrors} title={LIBRARY_ACTION_TIP.REPORT}>
            Scan Report
          </button>
          <button className="btn btn--danger" onClick={onRemove} title={LIBRARY_ACTION_TIP.REMOVE}>
            Remove
          </button>
        </div>
      </div>
    </div>
  );
}
