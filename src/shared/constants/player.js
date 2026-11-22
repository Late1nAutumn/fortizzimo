// Playback, queue and audio output tuning.

export const PLAYER_STATUS = Object.freeze({
  PLAYING: 'playing',
  PAUSED: 'paused',
  STOPPED: 'stopped',
});

export const REPEAT_MODE = Object.freeze({
  OFF: 'off',
  ALL: 'all',
  ONE: 'one',
});

export const PLAYER_ERROR_REASON = Object.freeze({
  OFFLINE: 'offline',
  MISSING: 'missing',
  DECODE: 'decode',
});

export const PREV_RESTART_THRESHOLD_SEC = 3;
export const SEEK_END_MARGIN_SEC = 0.05;
export const POSITION_PUSH_INTERVAL_MS = 250;
export const POSITION_PERSIST_INTERVAL_MS = 5000;
export const RUN_BOUNDARY_EPSILON_SEC = 0.002;
export const RUN_MAX_ITEMS = 999;
export const END_FILE_GRACE_MS = 300;
export const SKIP_ERROR_EVENTS_MAX = 20;

export const MPV_PIPE_PREFIX = '\\\\.\\pipe\\fortizzimo-mpv-';
export const MPV_CONNECT_TIMEOUT_MS = 5000;
export const MPV_RESTART_MAX_PER_MINUTE = 3;
export const MPV_PROBE_TIMEOUT_MS = 15000;

export const HELPER_RESTART_MAX = 5;
export const HELPER_RESTART_BASE_MS = 500;
export const HELPER_CALL_TIMEOUT_MS = 8000;

export const VOLUME_MIN = 0;
export const VOLUME_MAX = 100;
export const DEFAULT_VOLUME = 70;
export const VOLUME_CONTEXT_DEBOUNCE_MS = 400;
export const VOLUME_PERSIST_DEBOUNCE_MS = 500;

export const MPV_AUTO_DEVICE = 'auto';
export const MPV_WASAPI_PREFIX = 'wasapi/';
