import './ExclusionDirRow.css';
import IconFolder from '../icons/IconFolder.jsx';
import IconForward from '../icons/IconForward.jsx';

export default function ExclusionDirRow({ rel, checked, onToggle, onOpen }) {
  return (
    <div className="exclusion-dir-row">
      <input type="checkbox" checked={checked} onChange={onToggle} />
      <IconFolder size={14} className="exclusion-dir-icon" />
      <span className="ellipsis exclusion-dir-name" title={rel}>
        {rel.split('/').pop()}
      </span>
      {!checked && (
        <button className="icon-btn" onClick={onOpen} title="Open folder">
          <IconForward size={14} />
        </button>
      )}
    </div>
  );
}
