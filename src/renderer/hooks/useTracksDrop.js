import { useState } from 'react';
import { DND_MIME } from '../../shared/constants/index.js';
import { afterDrag } from '../util/dragSession.js';

// Drop target for dragged tracks. onDropTracks(refs) runs once the drag has fully ended.
export function useTracksDrop(onDropTracks) {
  const [hot, setHot] = useState(false);
  const accepts = (e) => Array.from(e.dataTransfer.types).includes(DND_MIME.TRACKS);
  const handlers = {
    onDragOver: (e) => {
      if (!accepts(e)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      setHot(true);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setHot(false);
    },
    onDrop: (e) => {
      setHot(false);
      if (!accepts(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const refs = JSON.parse(e.dataTransfer.getData(DND_MIME.TRACKS));
      afterDrag(() => onDropTracks(refs));
    },
  };
  return { hot, handlers };
}
