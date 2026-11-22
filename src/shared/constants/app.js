// App-wide constants: paths, errors, settings keys, UI.

export const APP_NAME = 'Fortizzimo';
export const DATA_DIR_NAME = 'data';
export const DB_FILE_NAME = 'library.db';
export const DB_BUSY_TIMEOUT_MS = 5000;
export const QUIT_SCAN_WAIT_MS = 3000;
export const CUE_PREVIEW_BYTES = 4096;
export const WINDOW_WIDTH = 1280;
export const WINDOW_HEIGHT = 820;
export const WINDOW_MIN_WIDTH = 900;
export const WINDOW_MIN_HEIGHT = 600;
export const WINDOW_BACKGROUND = '#16171b';
export const DEV_APP_DIR_ENV = 'FORTIZZIMO_APP_DIR';
export const DEV_APP_DIR_DEFAULT = '.devapp';

export const IMAGE_PROTOCOL = 'fzimg';

export const LOG_SCOPE = Object.freeze({
  MAIN: 'main',
  SCAN: 'scan',
  PLAYBACK: 'playback',
  AUDIO: 'audio',
});
export const LOG_MAX_BYTES = 3 * 1024 * 1024;
export const LOG_ARCHIVES_KEPT = 3;

export const ERR = Object.freeze({
  LIBRARY_OVERLAP: 'ERR_LIBRARY_OVERLAP',
  LIBRARY_OFFLINE: 'ERR_LIBRARY_OFFLINE',
  PATH_NOT_FOUND: 'ERR_PATH_NOT_FOUND',
  REMAP_VERIFY_FAILED: 'ERR_REMAP_VERIFY_FAILED',
  SCAN_RUNNING: 'ERR_SCAN_RUNNING',
  TRACK_UNAVAILABLE: 'ERR_TRACK_UNAVAILABLE',
  MPV_UNAVAILABLE: 'ERR_MPV_UNAVAILABLE',
  HELPER_UNAVAILABLE: 'ERR_HELPER_UNAVAILABLE',
  INVALID_ARGUMENT: 'ERR_INVALID_ARGUMENT',
  INTERNAL: 'ERR_INTERNAL',
});

export const SETTING = Object.freeze({
  AUTO_REMAP: 'autoRemap',
  OUTPUT_FOLLOW_DEFAULT: 'output.followDefault',
  OUTPUT_DEVICE_ID: 'output.deviceId',
  PLAYER_VOLUME: 'player.volume',
  PLAYER_MUTED: 'player.muted',
  PLAYER_REPEAT: 'player.repeat',
  PLAYER_SHUFFLE: 'player.shuffle',
  PLAYER_CURRENT_INDEX: 'player.currentIndex',
  PLAYER_POSITION_SEC: 'player.positionSec',
  PLAYER_SHUFFLE_ORDER: 'player.shuffleOrder',
  UI_ALBUM_SORT: 'ui.albumSort',
  UI_LIBRARY_FILTER: 'ui.libraryFilter',
});

export const TOAST_LEVEL = Object.freeze({
  INFO: 'info',
  WARN: 'warn',
  ERROR: 'error',
});

export const SEARCH_DEBOUNCE_MS = 120;
export const SEARCH_LIMIT_PER_GROUP = 50;

export const ALBUM_SORT = Object.freeze({
  TITLE: 'title',
  ARTIST: 'artist',
  YEAR: 'year',
  ADDED: 'added',
});
export const SORT_DIR = Object.freeze({
  ASC: 'asc',
  DESC: 'desc',
});
export const TRACK_SORT = Object.freeze({
  TITLE: 'title',
  ARTIST: 'artist',
  ALBUM: 'album',
  DURATION: 'duration',
});

export const VIEW = Object.freeze({
  ALBUMS: 'ALBUMS',
  ALBUM_DETAIL: 'ALBUM_DETAIL',
  ARTISTS: 'ARTISTS',
  ARTIST_DETAIL: 'ARTIST_DETAIL',
  TRACKS: 'TRACKS',
  FOLDERS: 'FOLDERS',
  SEARCH: 'SEARCH',
  PLAYLIST: 'PLAYLIST',
  LIBRARIES: 'LIBRARIES',
  SETTINGS: 'SETTINGS',
  SCAN_ERRORS: 'SCAN_ERRORS',
});

export const MODAL = Object.freeze({
  CONFIRM: 'CONFIRM',
  REMAP: 'REMAP',
  EXCLUSIONS: 'EXCLUSIONS',
  CUE_ENCODING: 'CUE_ENCODING',
  TRACK_DETAILS: 'TRACK_DETAILS',
  COVER_VIEWER: 'COVER_VIEWER',
  PLAYLIST_NAME: 'PLAYLIST_NAME',
  ADD_TO_PLAYLIST: 'ADD_TO_PLAYLIST',
});

export const ALBUM_CARD_WIDTH = 180;
export const ALBUM_CARD_EXTRA_HEIGHT = 56;
export const ALBUM_GRID_GAP = 20;
export const ALBUM_GRID_OVERSCAN = 3;
export const TRACK_ROW_HEIGHT = 32;
export const ARTIST_ROW_HEIGHT = 40;
export const TRACK_LIST_OVERSCAN = 10;
export const TOAST_DURATION_MS = 4500;
export const DOUBLE_CLICK_DELAY_MS = 250;
export const QUEUE_ITEM_HEIGHT = 52;
export const TOAST_MAX_VISIBLE = 4;
export const UNKNOWN_DURATION_TEXT = '--:--';
