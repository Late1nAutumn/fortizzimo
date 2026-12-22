import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import './CategoryTree.css';
import { CATEGORY_TREE_WIDTH, DND_MIME } from '../../shared/constants/index.js';
import { childrenMap } from '../../shared/categoryTree.js';
import { useCategoryStore } from '../stores/categoryStore.js';
import { handleDrop, newCategory } from '../actions/categoryActions.js';
import CategoryNode from './CategoryNode.jsx';
import CategoryUncategorized from './CategoryUncategorized.jsx';
import IconPlus from '../icons/IconPlus.jsx';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

// Left pane of the Categories view. Dropping a category on the empty area moves it to
// the end of the top level.
export default function CategoryTree() {
  const tree = useCategoryStore((s) => s.tree);
  const kids = useMemo(() => childrenMap(tree.nodes), [tree.nodes]);
  const roots = kids.get(null) || [];
  const [hot, setHot] = useState(false);
  const bodyRef = useRef(null);
  useScrollMemory(bodyRef, { part: 'tree', ready: tree.nodes.length > 0 });

  return (
    <aside className="category-tree" style={{ '--tree-width': `${CATEGORY_TREE_WIDTH}px` }}>
      <div className="category-tree-head">
        <span>Categories</span>
        <button className="icon-btn" title="New Category" onClick={() => newCategory(null)}>
          <IconPlus size={14} />
        </button>
      </div>
      {/* Hidden while empty; Remove from Category stays in the album menu. */}
      {tree.uncategorized > 0 && <CategoryUncategorized count={tree.uncategorized} />}
      <div
        ref={bodyRef}
        className={clsx('category-tree-body', hot && 'category-tree-body--drop')}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes(DND_MIME.CATEGORY)) return;
          e.preventDefault();
          setHot(true);
        }}
        onDragLeave={() => setHot(false)}
        onDrop={(e) => {
          e.preventDefault();
          setHot(false);
          handleDrop(e, null, null);
        }}
      >
        {roots.map((n) => (
          <CategoryNode key={n.id} node={n} depth={0} childrenOf={kids} />
        ))}
        {!roots.length && (
          <button className="category-tree-empty" onClick={() => newCategory(null)}>
            Create your first category
          </button>
        )}
      </div>
    </aside>
  );
}
