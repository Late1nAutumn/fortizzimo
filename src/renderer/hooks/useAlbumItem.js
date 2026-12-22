import { useEffect, useRef } from 'react';
import { VIEW, DOUBLE_CLICK_DELAY_MS, DND_MIME } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { queue } from '../stores/queueStore.js';
import { albumMenu, openMenu } from '../actions/menus.js';

// Shared behaviour of an album card / list row (FR-60, FR-94c): single click opens the album
// (delayed so a double click is not swallowed), double click plays it, Ctrl / Shift + click
// selects when onSelect is given, and the item drags its selection onto the category tree.
export function useAlbumItem(album, selectedIds = null, onSelect = null) {
  const navigate = useUiStore((s) => s.navigate);
  const toast = useUiStore((s) => s.toast);
  const clickTimer = useRef(null);
  useEffect(() => () => clearTimeout(clickTimer.current), []);

  const selected = !!selectedIds?.has(album.id);
  // The whole selection travels with a selected item; otherwise just this album.
  const ids = selected ? [...selectedIds] : [album.id];
  const play = (e) => {
    e?.stopPropagation();
    clearTimeout(clickTimer.current);
    queue.replace({ albumId: album.id }, 0).catch((err) => toast('error', err.message));
  };
  const handlers = {
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData(DND_MIME.ALBUMS, JSON.stringify(ids));
      e.dataTransfer.effectAllowed = 'move';
    },
    onClick: (e) => {
      clearTimeout(clickTimer.current);
      if (onSelect && (e.ctrlKey || e.shiftKey || e.metaKey)) {
        onSelect(album, e);
        return;
      }
      clickTimer.current = setTimeout(() => navigate(VIEW.ALBUM_DETAIL, { id: album.id }), DOUBLE_CLICK_DELAY_MS);
    },
    onDoubleClick: play,
    onContextMenu: (e) => openMenu(e, albumMenu(album, ids)),
  };
  return { selected, play, handlers };
}
