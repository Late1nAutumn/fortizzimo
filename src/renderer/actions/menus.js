// Context-menu item builders (data only, rendered by ContextMenu).
import { MODAL, VIEW } from '../../shared/constants/index.js';
import { CH } from '../../shared/channels.js';
import { invoke } from '../api/fz.js';
import { trackCount } from '../util/format.js';
import { queue } from '../stores/queueStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { assignAlbums, deleteCategory, newCategory, playCategory, queueCategory, renameCategory } from './categoryActions.js';

const ui = () => useUiStore.getState();

function report(p) {
  p.catch((e) => ui().toast('error', e.message));
}

// selection: the tracks the menu applies to (the multi-selection the row belongs to).
export function trackMenu(track, { list = null, index = 0, selection = [track], extra = [] } = {}) {
  const refs = { refs: selection.map((t) => t.ref) };
  if (selection.length > 1) {
    const n = ` (${trackCount(selection.length)})`;
    return [
      { label: `Play${n}`, onClick: () => report(queue.replace(refs, 0)) },
      { label: `Play Next${n}`, onClick: () => report(queue.insertNext(refs)) },
      { label: `Add to Queue${n}`, onClick: () => report(queue.append(refs)) },
      { label: `Add to Playlist...${n}`, onClick: () => ui().openModal(MODAL.ADD_TO_PLAYLIST, { payload: refs }) },
      ...extra,
    ];
  }
  return [
    {
      label: 'Play',
      onClick: () => report(list ? queue.replace({ refs: list.map((t) => t.ref) }, index) : queue.replace(refs, 0)),
    },
    { label: 'Play Next', onClick: () => report(queue.insertNext(refs)) },
    { label: 'Add to Queue', onClick: () => report(queue.append(refs)) },
    { label: 'Add to Playlist...', onClick: () => ui().openModal(MODAL.ADD_TO_PLAYLIST, { payload: refs }) },
    ...(track.albumId ? [{ label: 'Go to Album', onClick: () => ui().navigate(VIEW.ALBUM_DETAIL, { id: track.albumId }) }] : []),
    ...(track.id
      ? [
          { label: 'Show in Folder', onClick: () => report(invoke(CH.TRACK_SHOW_IN_FOLDER, { trackId: track.id })) },
          { label: 'Track Details', onClick: () => ui().openModal(MODAL.TRACK_DETAILS, { trackId: track.id }) },
        ]
      : []),
    ...extra,
  ];
}

// ids: the album multi-selection the card belongs to (category moves apply to all of them).
export function albumMenu(album, ids = [album.id]) {
  const payload = { albumId: album.id };
  const many = ids.length > 1 ? ` (${ids.length} albums)` : '';
  return [
    { label: 'Play', onClick: () => report(queue.replace(payload, 0)) },
    { label: 'Play Next', onClick: () => report(queue.insertNext(payload)) },
    { label: 'Add to Queue', onClick: () => report(queue.append(payload)) },
    { label: 'Add to Playlist...', onClick: () => ui().openModal(MODAL.ADD_TO_PLAYLIST, { payload }) },
    { label: 'Open Album', onClick: () => ui().navigate(VIEW.ALBUM_DETAIL, { id: album.id }) },
    { label: 'Change Cover...', onClick: () => ui().openModal(MODAL.CHANGE_COVER, { albumId: album.id, title: album.title }) },
    { label: `Move to Category...${many}`, onClick: () => ui().openModal(MODAL.MOVE_TO_CATEGORY, { albumIds: ids }) },
    ...(album.categoryId != null || ids.length > 1
      ? [{ label: `Remove from Category${many}`, onClick: () => assignAlbums(ids, null) }]
      : []),
  ];
}

export function categoryMenu(node) {
  return [
    { label: 'Play', onClick: () => playCategory(node.id) },
    { label: 'Add to Queue', onClick: () => queueCategory(node.id) },
    { label: 'New Subcategory...', onClick: () => newCategory(node.id) },
    { label: 'Rename...', onClick: () => renameCategory(node) },
    { label: 'Delete...', danger: true, onClick: () => deleteCategory(node) },
  ];
}

export function openMenu(e, items) {
  e.preventDefault();
  e.stopPropagation();
  ui().showContextMenu(e.clientX, e.clientY, items);
}
