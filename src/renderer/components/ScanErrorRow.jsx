import './ScanErrorRow.css';

const STAGE_LABEL = Object.freeze({
  walk: 'Folder',
  tags: 'Read',
  cue_parse: 'CUE',
  cue_file_ref: 'CUE file',
  cue_duplicate: 'CUE duplicate',
  cover: 'Cover',
  thumb: 'Cover',
});

export default function ScanErrorRow({ row, onFixEncoding }) {
  return (
    <div className="scan-error-row">
      <span className="scan-error-stage">{STAGE_LABEL[row.stage] || row.stage}</span>
      <div className="scan-error-text">
        <div className="scan-error-path">{row.rel_path}</div>
        <div className="scan-error-message muted">{row.message}</div>
      </div>
      {onFixEncoding && (
        <button className="btn" onClick={onFixEncoding}>
          Change Encoding
        </button>
      )}
    </div>
  );
}
