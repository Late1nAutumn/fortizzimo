import { useState } from 'react';
import clsx from 'clsx';
import './CategoryNode.css';
import { DND_MIME, UNCATEGORIZED } from '../../shared/constants/index.js';
import { useCategoryStore } from '../stores/categoryStore.js';
import { assignAlbums } from '../actions/categoryActions.js';
import { afterDrag } from '../util/dragSession.js';
import IconInbox from '../icons/IconInbox.jsx';

// Virtual "Uncategorized" node pinned above the tree (FR-94d). Dropping albums here
// removes them from their category.
export default function CategoryUncategorized({ count }) {
  const selected = useCategoryStore((s) => s.selectedId === UNCATEGORIZED);
  const select = useCategoryStore((s) => s.select);
  const [hot, setHot] = useState(false);
  const accepts = (e) => Array.from(e.dataTransfer.types).includes(DND_MIME.ALBUMS);
  return (
    <div
      className={clsx('category-node-row', selected && 'category-node-row--selected', hot && 'category-node-row--drop-inside')}
      tabIndex={0}
      onClick={() => select(UNCATEGORIZED)}
      onDragOver={(e) => {
        if (!accepts(e)) return;
        e.preventDefault();
        setHot(true);
      }}
      onDragLeave={() => setHot(false)}
      onDrop={(e) => {
        e.preventDefault();
        setHot(false);
        const ids = e.dataTransfer.getData(DND_MIME.ALBUMS);
        if (ids) {
          const list = JSON.parse(ids);
          afterDrag(() => assignAlbums(list, null));
        }
      }}
    >
      <span className="category-node-toggle category-node-toggle--empty" />
      <IconInbox size={15} className="category-node-icon" />
      <span className="category-node-name ellipsis">Uncategorized</span>
      <span className="category-node-count">{count}</span>
    </div>
  );
}
