import { create } from 'zustand';
import { CH, EV } from '../../shared/channels.js';
import { UNCATEGORIZED } from '../../shared/constants/index.js';
import { invoke, on } from '../api/fz.js';

// Category tree for the current library filter, plus view state that survives navigation
// (selection, expanded nodes, album multi-selection). Not persisted.
export const useCategoryStore = create((set, get) => ({
  tree: { nodes: [], uncategorized: 0 },
  loaded: false,
  version: 0,
  selectedId: UNCATEGORIZED,
  expanded: new Set(),
  async load(libraryId) {
    set({ tree: await invoke(CH.CATEGORY_TREE, { libraryId }), loaded: true });
  },
  init() {
    on(EV.CATEGORY_CHANGED, () => set({ version: get().version + 1 }));
  },
  select(id) {
    set({ selectedId: id });
  },
  toggle(id, open) {
    const next = new Set(get().expanded);
    if (open ?? !next.has(id)) next.add(id);
    else next.delete(id);
    set({ expanded: next });
  },
}));

export const categories = {
  create: (parentId, name) => invoke(CH.CATEGORY_CREATE, { parentId, name }),
  rename: (id, name) => invoke(CH.CATEGORY_RENAME, { id, name }),
  move: (id, parentId, index) => invoke(CH.CATEGORY_MOVE, { id, parentId, index }),
  remove: (id) => invoke(CH.CATEGORY_DELETE, { id }),
  impact: (id) => invoke(CH.CATEGORY_DELETE_IMPACT, { id }),
  assign: (albumIds, categoryId) => invoke(CH.CATEGORY_ASSIGN, { albumIds, categoryId }),
};
