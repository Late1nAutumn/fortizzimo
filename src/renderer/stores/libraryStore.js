import { create } from 'zustand';
import { CH, EV } from '../../shared/channels.js';
import { DEFAULT_ALBUM_LAYOUT, SETTING } from '../../shared/constants/index.js';
import { invoke, on } from '../api/fz.js';

// Libraries, status and a data version counter views use to refetch.
export const useLibraryStore = create((set, get) => ({
  libraries: [],
  libraryFilter: null,
  dataVersion: 0,
  albumLayout: DEFAULT_ALBUM_LAYOUT,
  async load() {
    const [libraries, s] = await Promise.all([invoke(CH.LIBRARY_LIST), invoke(CH.SETTINGS_GET_ALL)]);
    set({ libraries, libraryFilter: s.libraryFilter ?? null, albumLayout: s.albumLayout || DEFAULT_ALBUM_LAYOUT });
  },
  // Grid or list for the Albums and Categories views; one shared, persisted choice.
  setAlbumLayout(layout) {
    set({ albumLayout: layout });
    invoke(CH.SETTINGS_SET, { key: SETTING.UI_ALBUM_LAYOUT, value: layout }).catch(() => {});
  },
  setFilter(id) {
    set({ libraryFilter: id, dataVersion: get().dataVersion + 1 });
    invoke(CH.SETTINGS_SET, { key: SETTING.UI_LIBRARY_FILTER, value: id }).catch(() => {});
  },
  bump() {
    set({ dataVersion: get().dataVersion + 1 });
  },
  init() {
    on(EV.LIBRARY_STATUS_CHANGED, (libraries) => set({ libraries }));
    on(EV.LIBRARY_DATA_CHANGED, () => get().bump());
    return get().load();
  },
}));
