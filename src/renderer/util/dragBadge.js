import './dragBadge.css';

// Small label that follows the cursor during a drag instead of a picture of the row.
// The browser copies the element when dragstart returns, so it is removed right after.
export function setDragBadge(e, text) {
  const el = document.createElement('div');
  el.className = 'drag-badge';
  el.textContent = text;
  document.body.appendChild(el);
  e.dataTransfer.setDragImage(el, -14, -6);
  setTimeout(() => el.remove(), 0);
}
