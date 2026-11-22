import { create } from 'zustand';
import { CH, EV } from '../../shared/channels.js';
import { invoke, on } from '../api/fz.js';

export const useQueueStore = create((set) => ({
  items: [],
  currentIndex: -1,
  init() {
    on(EV.QUEUE_CHANGED, (q) => set(q.items ? q : { currentIndex: q.currentIndex }));
    return invoke(CH.QUEUE_GET).then((q) => set(q));
  },
}));

// payload: {refs} | {albumId} | {albumIds} | {playlistId}
export const queue = {
  replace: (payload, startIndex = 0) => invoke(CH.QUEUE_REPLACE, { ...payload, startIndex }),
  append: (payload) => invoke(CH.QUEUE_APPEND, payload),
  insertNext: (payload) => invoke(CH.QUEUE_INSERT_NEXT, payload),
  remove: (indices) => invoke(CH.QUEUE_REMOVE, { indices }),
  move: (from, to) => invoke(CH.QUEUE_MOVE, { from, to }),
  clear: () => invoke(CH.QUEUE_CLEAR),
  saveAsPlaylist: (name) => invoke(CH.QUEUE_SAVE_AS_PLAYLIST, { name }),
};
