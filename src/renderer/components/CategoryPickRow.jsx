import './CategoryPickRow.css';
import { CATEGORY_INDENT_PX } from '../../shared/constants/index.js';
import IconFolder from '../icons/IconFolder.jsx';

// One indented row in the Move to Category picker.
export default function CategoryPickRow({ node, depth, onPick }) {
  return (
    <button
      className="category-pick-row"
      style={{ '--depth': depth, '--indent': `${CATEGORY_INDENT_PX}px` }}
      onClick={() => onPick(node)}
      title={node.name}
    >
      <IconFolder size={14} className="category-pick-row-icon" />
      <span className="ellipsis">{node.name}</span>
    </button>
  );
}
