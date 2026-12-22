import { useState } from 'react';
import clsx from 'clsx';
import './CategoryNode.css';
import { CATEGORY_INDENT_PX, DND_MIME } from '../../shared/constants/index.js';
import { useCategoryStore } from '../stores/categoryStore.js';
import { categoryMenu, openMenu } from '../actions/menus.js';
import { dropZone, handleDrop, renameCategory } from '../actions/categoryActions.js';
import IconChevron from '../icons/IconChevron.jsx';
import IconFolder from '../icons/IconFolder.jsx';

const hasType = (e, t) => Array.from(e.dataTransfer.types).includes(t);

// One category row plus its expanded children (recursive). Accepts dropped albums
// (assign) and dropped categories (before / inside / after).
export default function CategoryNode({ node, depth, childrenOf }) {
  const selected = useCategoryStore((s) => s.selectedId === node.id);
  const open = useCategoryStore((s) => !s.collapsed.has(node.id));
  const select = useCategoryStore((s) => s.select);
  const toggle = useCategoryStore((s) => s.toggle);
  const [zone, setZone] = useState(null);
  const kids = childrenOf.get(node.id) || [];

  function over(e) {
    const albums = hasType(e, DND_MIME.ALBUMS);
    if (!albums && !hasType(e, DND_MIME.CATEGORY)) return;
    e.preventDefault();
    e.stopPropagation();
    setZone(dropZone(e, !albums));
  }
  function drop(e) {
    e.preventDefault();
    e.stopPropagation();
    const z = zone;
    setZone(null);
    handleDrop(e, node, z);
  }

  return (
    <div className="category-node">
      <div
        className={clsx('category-node-row', selected && 'category-node-row--selected', zone && `category-node-row--drop-${zone}`)}
        style={{ '--depth': depth, '--indent': `${CATEGORY_INDENT_PX}px` }}
        tabIndex={0}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(DND_MIME.CATEGORY, String(node.id));
          e.dataTransfer.effectAllowed = 'move';
        }}
        onDragOver={over}
        onDragLeave={() => setZone(null)}
        onDrop={drop}
        onClick={() => select(node.id)}
        onDoubleClick={() => kids.length && toggle(node.id)}
        onKeyDown={(e) => {
          if (e.key === 'F2') renameCategory(node);
          if (e.key === 'ArrowRight' && kids.length) toggle(node.id, true);
          if (e.key === 'ArrowLeft') toggle(node.id, false);
        }}
        onContextMenu={(e) => openMenu(e, categoryMenu(node))}
        title={node.name}
      >
        <button
          className={clsx('category-node-toggle', open && 'category-node-toggle--open', !kids.length && 'category-node-toggle--empty')}
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            toggle(node.id);
          }}
        >
          <IconChevron size={12} />
        </button>
        <IconFolder size={15} className="category-node-icon" />
        <span className="category-node-name ellipsis">{node.name}</span>
        <span className="category-node-count">{node.totalCount}</span>
      </div>
      {open && kids.map((c) => <CategoryNode key={c.id} node={c} depth={depth + 1} childrenOf={childrenOf} />)}
    </div>
  );
}
