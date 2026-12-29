import { create } from 'zustand';
import { CH, EV } from '../../shared/channels.js';
import { invoke, on } from '../api/fz.js';

export const usePlaylistStore = create((set, get) => ({
  playlists: [],
  version: 0,
  async load() {
    set({ playlists: await invoke(CH.PLAYLIST_LIST) });
  },
  init() {
    on(EV.PLAYLIST_CHANGED, () => {
      set({ version: get().version + 1 });
      get().load();
    });
    return get().load();
  },
}));

export const playlists = {
  create: (name) => invoke(CH.PLAYLIST_CREATE, { name }),
  rename: (id, name) => invoke(CH.PLAYLIST_RENAME, { id, name }),
  remove: (id) => invoke(CH.PLAYLIST_DELETE, { id }),
  setOrder: (ids) => invoke(CH.PLAYLIST_SET_ORDER, { ids }),
  entries: (id) => invoke(CH.PLAYLIST_ENTRIES, { id }),
  add: (id, payload) => invoke(CH.PLAYLIST_ADD, { id, ...payload }),
  removeEntries: (id, entryIds) => invoke(CH.PLAYLIST_REMOVE_ENTRIES, { id, entryIds }),
  reorder: (id, entryIds) => invoke(CH.PLAYLIST_REORDER, { id, entryIds }),
};
