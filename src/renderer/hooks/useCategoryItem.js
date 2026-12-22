import { useEffect, useRef, useState } from 'react';
import { DND_MIME, DOUBLE_CLICK_DELAY_MS, CATEGORY_DROP } from '../../shared/constants/index.js';
import { useCategoryStore } from '../stores/categoryStore.js';
import { handleDrop, playCategory } from '../actions/categoryActions.js';
import { categoryMenu, openMenu } from '../actions/menus.js';

const accepts = (e) => {
  const types = Array.from(e.dataTransfer.types);
  return types.includes(DND_MIME.ALBUMS) || types.includes(DND_MIME.CATEGORY);
};

// Shared behaviour of a subcategory card / list row in its parent's album view:
// click opens it, double click plays it, albums or categories dropped on it move into it.
export function useCategoryItem(node) {
  const select = useCategoryStore((s) => s.select);
  const toggle = useCategoryStore((s) => s.toggle);
  const [hot, setHot] = useState(false);
  const clickTimer = useRef(null);
  useEffect(() => () => clearTimeout(clickTimer.current), []);

  const handlers = {
    onClick: () => {
      clearTimeout(clickTimer.current);
      clickTimer.current = setTimeout(() => {
        if (node.parentId != null) toggle(node.parentId, true);
        select(node.id);
      }, DOUBLE_CLICK_DELAY_MS);
    },
    onDoubleClick: () => {
      clearTimeout(clickTimer.current);
      playCategory(node.id);
    },
    onContextMenu: (e) => openMenu(e, categoryMenu(node)),
    onDragOver: (e) => {
      if (!accepts(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setHot(true);
    },
    onDragLeave: () => setHot(false),
    onDrop: (e) => {
      e.preventDefault();
      e.stopPropagation();
      setHot(false);
      handleDrop(e, node, CATEGORY_DROP.INSIDE);
    },
  };
  return { hot, handlers };
}
