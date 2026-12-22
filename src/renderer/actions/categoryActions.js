// Category commands shared by the tree, its context menu and drag-and-drop (FR-94).
import { CH } from '../../shared/channels.js';
import { CATEGORY_DROP, CATEGORY_DROP_EDGE_RATIO, DND_MIME, MODAL, UNCATEGORIZED } from '../../shared/constants/index.js';
import { childrenMap } from '../../shared/categoryTree.js';
import { invoke } from '../api/fz.js';
import { categories, useCategoryStore } from '../stores/categoryStore.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { queue } from '../stores/queueStore.js';
import { afterDrag } from '../util/dragSession.js';

const ui = () => useUiStore.getState();
const cats = () => useCategoryStore.getState();
const report = (p) => p.catch((e) => ui().toast('error', e.message));

export function categoryTracks(categoryId) {
  return invoke(CH.CATEGORY_TRACKS, { categoryId, libraryId: useLibraryStore.getState().libraryFilter });
}

export function playCategory(categoryId) {
  report(
    categoryTracks(categoryId).then((tracks) => {
      if (!tracks.length) throw new Error('This category has no tracks');
      return queue.replace({ refs: tracks.map((t) => t.ref) }, 0);
    }),
  );
}

export function queueCategory(categoryId) {
  report(categoryTracks(categoryId).then((tracks) => tracks.length && queue.append({ refs: tracks.map((t) => t.ref) })));
}

export function newCategory(parentId = null, assignAlbumIds = null) {
  ui().openModal(MODAL.CATEGORY_NAME, { mode: 'create', parentId, assignAlbumIds });
}

export function renameCategory(node) {
  ui().openModal(MODAL.CATEGORY_NAME, { mode: 'rename', id: node.id, name: node.name });
}

export function deleteCategory(node) {
  report(
    categories.impact(node.id).then(({ subcategories, albums }) => {
      const parts = [];
      if (subcategories) parts.push(`${subcategories} subcategor${subcategories === 1 ? 'y' : 'ies'} will also be deleted.`);
      parts.push(`${albums} album${albums === 1 ? '' : 's'} will become uncategorized. Music files are not affected.`);
      ui().openModal(MODAL.CONFIRM, {
        title: 'Delete Category',
        message: `Delete "${node.name}"? ${parts.join(' ')}`,
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: async () => {
          await categories.remove(node.id);
          if (cats().selectedId === node.id) cats().select(UNCATEGORIZED);
        },
      });
    }),
  );
}

export function assignAlbums(albumIds, categoryId) {
  report(
    categories.assign(albumIds, categoryId).then((r) => {
      const n = r.assigned;
      const what = `${n} album${n === 1 ? '' : 's'}`;
      ui().toast('info', categoryId == null || categoryId === UNCATEGORIZED ? `Removed ${what} from its category` : `Moved ${what}`);
    }),
  );
}

/** Drop zone of a dragged category over a node row, from the pointer position. */
export function dropZone(e, allowEdges) {
  if (!allowEdges) return CATEGORY_DROP.INSIDE;
  const r = e.currentTarget.getBoundingClientRect();
  const y = (e.clientY - r.top) / r.height;
  if (y < CATEGORY_DROP_EDGE_RATIO) return CATEGORY_DROP.BEFORE;
  if (y > 1 - CATEGORY_DROP_EDGE_RATIO) return CATEGORY_DROP.AFTER;
  return CATEGORY_DROP.INSIDE;
}

/** Move category `id` relative to `target` (a node, or null for "end of top level"). */
export function dropCategory(id, target, zone) {
  if (target && target.id === id) return;
  const { nodes } = cats().tree;
  const kids = childrenMap(nodes);
  if (!target) {
    const roots = (kids.get(null) || []).filter((n) => n.id !== id);
    report(categories.move(id, null, roots.length));
    return;
  }
  if (zone === CATEGORY_DROP.INSIDE) {
    const children = (kids.get(target.id) || []).filter((n) => n.id !== id);
    report(categories.move(id, target.id, children.length).then(() => cats().toggle(target.id, true)));
    return;
  }
  const sibs = (kids.get(target.parentId ?? null) || []).filter((n) => n.id !== id);
  const at = sibs.findIndex((n) => n.id === target.id);
  report(categories.move(id, target.parentId ?? null, zone === CATEGORY_DROP.BEFORE ? at : at + 1));
}

/** Handle a drop on a node (or on the Uncategorized row / empty tree area). */
// dataTransfer is only readable during the drop event; the change itself waits for dragend.
export function handleDrop(e, target, zone) {
  const albums = e.dataTransfer.getData(DND_MIME.ALBUMS);
  if (albums) {
    const ids = JSON.parse(albums);
    afterDrag(() => assignAlbums(ids, target ? target.id : null));
    return;
  }
  const cat = e.dataTransfer.getData(DND_MIME.CATEGORY);
  if (cat) afterDrag(() => dropCategory(Number(cat), target, zone));
}
