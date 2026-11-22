import { create } from 'zustand';
import { CH, EV } from '../../shared/channels.js';
import { SCAN_STATUS } from '../../shared/constants/index.js';
import { invoke, on } from '../api/fz.js';
import { useUiStore } from './uiStore.js';

export const useScanStore = create((set) => ({
  running: false,
  progress: null,
  init() {
    on(EV.SCAN_PROGRESS, (p) => set({ running: true, progress: p }));
    on(EV.SCAN_FINISHED, (r) => {
      set({ running: false, progress: null });
      const toast = useUiStore.getState().toast;
      if (r.status === SCAN_STATUS.DONE) {
        toast('info', `Scan finished: ${r.added} added, ${r.modified} updated, ${r.removed} removed, ${r.errorCount} errors`);
      } else if (r.status === SCAN_STATUS.CANCELLED) {
        toast('warn', 'Scan cancelled');
      }
    });
    return invoke(CH.SCAN_GET_STATE).then((s) => set({ running: s.running, progress: s.progress || null }));
  },
}));

export const scan = {
  start: (libraryIds, mode) => {
    useScanStore.setState({ running: true });
    return invoke(CH.SCAN_START, { libraryIds, mode }).catch((e) => {
      useScanStore.setState({ running: false });
      throw e;
    });
  },
  cancel: () => invoke(CH.SCAN_CANCEL),
};
