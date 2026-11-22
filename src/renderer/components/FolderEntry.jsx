import './FolderEntry.css';
import IconFolder from '../icons/IconFolder.jsx';

export default function FolderEntry({ name, onOpen }) {
  return (
    <button className="folder-entry" onClick={onOpen} title={name}>
      <IconFolder size={16} className="folder-entry-icon" />
      <span className="ellipsis">{name}</span>
    </button>
  );
}
