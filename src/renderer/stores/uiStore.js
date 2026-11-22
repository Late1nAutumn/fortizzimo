import { create } from 'zustand';
import { VIEW, TOAST_DURATION_MS, TOAST_MAX_VISIBLE } from '../../shared/constants/index.js';

let toastSeq = 1;

// View stack (no router), modal, toasts, context menu.
export const useUiStore = create((set, get) => ({
  stack: [{ view: VIEW.ALBUMS, params: {} }],
  forward: [],
  modal: null, // {type, props}
  toasts: [],
  contextMenu: null, // {x, y, items:[{label, onClick, danger?, disabled?}]}
  queueOpen: true,

  current: () => get().stack[get().stack.length - 1],
  navigate(view, params = {}) {
    const cur = get().current();
    if (cur.view === view && JSON.stringify(cur.params) === JSON.stringify(params)) return;
    set({ stack: [...get().stack, { view, params }], forward: [] });
  },
  // Top-level navigation from the sidebar resets the history.
  goRoot(view, params = {}) {
    set({ stack: [{ view, params }], forward: [] });
  },
  back() {
    const s = get().stack;
    if (s.length <= 1) return;
    set({ stack: s.slice(0, -1), forward: [s[s.length - 1], ...get().forward] });
  },
  fwd() {
    const f = get().forward;
    if (!f.length) return;
    set({ stack: [...get().stack, f[0]], forward: f.slice(1) });
  },
  openModal(type, props = {}) {
    set({ modal: { type, props } });
  },
  closeModal() {
    set({ modal: null });
  },
  toast(level, message) {
    const id = toastSeq++;
    set({ toasts: [...get().toasts, { id, level, message }].slice(-TOAST_MAX_VISIBLE) });
    setTimeout(() => get().dismissToast(id), TOAST_DURATION_MS);
  },
  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
  showContextMenu(x, y, items) {
    set({ contextMenu: { x, y, items } });
  },
  hideContextMenu() {
    set({ contextMenu: null });
  },
  toggleQueue() {
    set({ queueOpen: !get().queueOpen });
  },
}));
