import { create } from 'zustand';
import { CH, EV } from '../../shared/channels.js';
import { PLAYER_STATUS, REPEAT_MODE } from '../../shared/constants/index.js';
import { invoke, on } from '../api/fz.js';

export const usePlayerStore = create((set) => ({
  status: PLAYER_STATUS.STOPPED,
  currentIndex: -1,
  track: null,
  positionSec: 0,
  durationSec: null,
  volume: 70,
  muted: false,
  repeat: REPEAT_MODE.OFF,
  shuffle: false,
  artworkDataUrl: null,
  waiting: false,
  init() {
    on(EV.PLAYER_STATE, (s) => set((prev) => ({ ...s, artworkDataUrl: s.artworkDataUrl ?? prev.artworkDataUrl })));
    return invoke(CH.PLAYER_GET_STATE).then((s) => set(s));
  },
  setLocalVolume(volume) {
    set({ volume });
  },
}));

export const player = {
  play: (queueIndex) => invoke(CH.PLAYER_PLAY, { queueIndex }),
  pause: () => invoke(CH.PLAYER_PAUSE),
  toggle: () => invoke(CH.PLAYER_TOGGLE),
  stop: () => invoke(CH.PLAYER_STOP),
  next: () => invoke(CH.PLAYER_NEXT),
  prev: () => invoke(CH.PLAYER_PREV),
  seek: (positionSec) => invoke(CH.PLAYER_SEEK, { positionSec }),
  setVolume: (volume) => invoke(CH.PLAYER_SET_VOLUME, { volume }),
  setMute: (muted) => invoke(CH.PLAYER_SET_MUTE, { muted }),
  setRepeat: (mode) => invoke(CH.PLAYER_SET_REPEAT, { mode }),
  setShuffle: (enabled) => invoke(CH.PLAYER_SET_SHUFFLE, { enabled }),
};
