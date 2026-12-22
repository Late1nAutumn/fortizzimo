// Defers work started by a drop until the drag session has fully ended.
//
// On Windows, Chromium runs an OLE drag loop. If the element that started the drag is
// removed from the DOM before dragend reaches it (for example the album card leaves the
// Uncategorized grid because the drop already re-fetched the list), the loop can be left
// half-finished: every later drag shows the "not allowed" cursor until the app restarts.
// Running the drop's work after dragend keeps the source element alive for the whole drag.
import { DRAG_END_FALLBACK_MS } from '../../shared/constants/index.js';

let active = false;
let queued = [];
let fallback = null;

function flush() {
  clearTimeout(fallback);
  fallback = null;
  active = false;
  const jobs = queued;
  queued = [];
  for (const fn of jobs) fn();
}

document.addEventListener('dragstart', () => {
  active = true;
}, true);
document.addEventListener('dragend', () => setTimeout(flush, 0), true);

/** Run fn once the current drag has ended (or right away when no drag is active). */
export function afterDrag(fn) {
  if (!active) {
    fn();
    return;
  }
  queued.push(fn);
  // dragend can be lost (source unmounted by something else); never hold the work forever.
  if (!fallback) fallback = setTimeout(flush, DRAG_END_FALLBACK_MS);
}
