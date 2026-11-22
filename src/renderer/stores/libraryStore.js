import { create } from 'zustand';
import { CH, EV } from '../../shared/channels.js';
import { SETTING } from '../../shared/constants/index.js';
import { invoke, on } from '../api/fz.js';

// Libraries, status and a data version counter views use to refetch.
export const useLibraryStore = create((set, get) => ({
  libraries: [],
  libraryFilter: null,
  dataVersion: 0,
  async load() {
    const [libraries, s] = await Promise.all([invoke(CH.LIBRARY_LIST), invoke(CH.SETTINGS_GET_ALL)]);
    set({ libraries, libraryFilter: s.libraryFilter ?? null });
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
