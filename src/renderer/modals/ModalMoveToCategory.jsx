import { useEffect, useState } from 'react';
import './ModalMoveToCategory.css';
import { CH } from '../../shared/channels.js';
import { preorder } from '../../shared/categoryTree.js';
import { invoke } from '../api/fz.js';
import { categories } from '../stores/categoryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { newCategory } from '../actions/categoryActions.js';
import ModalFrame from './ModalFrame.jsx';
import CategoryPickRow from '../components/CategoryPickRow.jsx';
import IconPlus from '../icons/IconPlus.jsx';

// Pick the category for one or more albums (FR-94c). An album has at most one category.
export default function ModalMoveToCategory({ albumIds, onClose }) {
  const toast = useUiStore((s) => s.toast);
  const [rows, setRows] = useState(null);

  useEffect(() => {
    invoke(CH.CATEGORY_TREE, {})
      .then((t) => setRows(preorder(t.nodes)))
      .catch((e) => toast('error', e.message));
  }, [toast]);

  async function pick(node) {
    try {
      const r = await categories.assign(albumIds, node.id);
      toast('info', `Moved ${r.assigned} album${r.assigned === 1 ? '' : 's'} to "${node.name}"`);
      onClose();
    } catch (e) {
      toast('error', e.message);
    }
  }

  const title = albumIds.length > 1 ? `Move ${albumIds.length} Albums to Category` : 'Move to Category';
  return (
    <ModalFrame title={title} onClose={onClose}>
      <div className="move-to-category-list">
        <button className="move-to-category-new" onClick={() => newCategory(null, albumIds)}>
          <IconPlus size={14} /> New Category...
        </button>
        {rows?.map(({ node, depth }) => (
          <CategoryPickRow key={node.id} node={node} depth={depth} onPick={pick} />
        ))}
        {rows && !rows.length && <div className="muted move-to-category-empty">No categories yet.</div>}
      </div>
    </ModalFrame>
  );
}
