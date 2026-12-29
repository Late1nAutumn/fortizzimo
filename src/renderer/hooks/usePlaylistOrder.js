import { useRef, useState } from 'react';
import { DND_MIME } from '../../shared/constants/index.js';
import { afterDrag } from '../util/dragSession.js';
import { gapAt, moveToGap } from '../util/listSelection.js';
import { reorderPlaylists } from '../actions/playlistActions.js';

// Drag to reorder the sidebar playlists. The list element is the drop target, so the space
// between and below the items counts too. gap: where the insertion line goes (0..n), or null.
export function usePlaylistOrder(list) {
  const [gap, setGap] = useState(null);
  const fromRef = useRef(-1);

  const accepts = (e) => fromRef.current >= 0 && Array.from(e.dataTransfer.types).includes(DND_MIME.PLAYLIST);
  // Gap under the pointer, or null where dropping would leave the order as it is.
  const gapUnder = (e) => {
    const rows = Array.from(e.currentTarget.children, (el) => {
      const r = el.getBoundingClientRect();
      return { start: r.top, end: r.bottom };
    });
    const g = gapAt(rows, e.clientY);
    return g === fromRef.current || g === fromRef.current + 1 ? null : g;
  };

  const startDrag = (e, index) => {
    fromRef.current = index;
    e.dataTransfer.setData(DND_MIME.PLAYLIST, String(list[index].id));
    e.dataTransfer.effectAllowed = 'move';
  };
  const handlers = {
    onDragOver: (e) => {
      if (!accepts(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setGap(gapUnder(e));
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setGap(null);
    },
    onDrop: (e) => {
      setGap(null);
      if (!accepts(e)) return;
      e.preventDefault();
      const g = gapUnder(e);
      if (g == null) return;
      const ids = moveToGap(list, fromRef.current, g).map((p) => p.id);
      afterDrag(() => reorderPlaylists(ids));
    },
    onDragEnd: () => {
      fromRef.current = -1;
      setGap(null);
    },
  };
  return { gap, startDrag, handlers };
}
