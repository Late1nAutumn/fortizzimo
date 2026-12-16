import { useLayoutEffect } from 'react';
import { CH } from '../../shared/channels.js';
import { invoke } from '../api/fz.js';
import { THUMBNAIL_CLIP_PAD } from '../../shared/constants/index.js';

// Clip the Windows taskbar preview to the now-playing text (no cover): the meta block's
// rendered text width, padded. The smaller the clip, the less Windows shrinks it.
// Window DIPs = CSS px here. `key` re-measures when the text changes.
export function useThumbnailClip(metaRef, key) {
  useLayoutEffect(() => {
    const meta = metaRef.current;
    if (!meta) return undefined;
    let last = '';
    const send = () => {
      const m = meta.getBoundingClientRect();
      let right = m.left;
      for (const el of meta.querySelectorAll('.ellipsis')) {
        const r = el.getBoundingClientRect();
        right = Math.max(right, Math.min(m.right, r.left + el.scrollWidth));
      }
      const x = Math.max(0, Math.round(m.left - THUMBNAIL_CLIP_PAD));
      const y = Math.max(0, Math.round(m.top - THUMBNAIL_CLIP_PAD));
      const rect = {
        x,
        y,
        width: Math.round(right + THUMBNAIL_CLIP_PAD) - x,
        height: Math.round(m.bottom + THUMBNAIL_CLIP_PAD) - y,
      };
      const k = JSON.stringify(rect);
      if (k === last || rect.width <= 0 || rect.height <= 0) return;
      last = k;
      invoke(CH.WINDOW_SET_THUMBNAIL_CLIP, rect).catch(() => {});
    };
    send();
    const ro = new ResizeObserver(send);
    ro.observe(meta);
    window.addEventListener('resize', send);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', send);
    };
  }, [metaRef, key]);
}
