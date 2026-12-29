// App-wide constants: paths, errors, settings keys, UI.

export const APP_NAME = 'Fortizzimo';
export const DATA_DIR_NAME = 'data';
export const DB_FILE_NAME = 'library.db';
export const DB_BUSY_TIMEOUT_MS = 5000;
export const QUIT_SCAN_WAIT_MS = 3000;
// Delay between answering the reset request and relaunching, so the renderer gets the reply.
export const RESET_RELAUNCH_DELAY_MS = 300;
export const CUE_PREVIEW_BYTES = 4096;
export const WINDOW_WIDTH = 1280;
export const WINDOW_HEIGHT = 820;
export const WINDOW_MIN_WIDTH = 900;
export const WINDOW_MIN_HEIGHT = 600;
export const WINDOW_BACKGROUND = '#000000';
// Height of the custom title bar; must match --titlebar-height in base.css.
export const TITLEBAR_HEIGHT = 48;
export const TITLEBAR_SYMBOL_COLOR = '#eef0f4';
// Windows truncates tray tooltips longer than this.
export const TRAY_TOOLTIP_MAX = 127;
// Taskbar thumbnail toolbar (Previous / Play-Pause / Next): icon renditions per display scale.
export const THUMBAR_ICON_SCALES = Object.freeze([1, 1.5, 2]);
export const THUMBAR_ICON_DIP = 16;
export const THUMBAR_ICON_COLOR = '#ffffff';
// Crop of the 24x24 icon canvas so the glyph fills the fixed system icon cell.
export const THUMBAR_ICON_VIEWBOX = '4 4 16 16';
// Padding (px) around the now-playing text the taskbar preview is clipped to.
export const THUMBNAIL_CLIP_PAD = 8;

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
  UI_ALBUM_LAYOUT: 'ui.albumLayout',
  UI_LIBRARY_FILTER: 'ui.libraryFilter',
  UI_THEME: 'ui.theme',
  UI_CJK_FONT: 'ui.cjkFont',
  CLOSE_TO_TRAY: 'window.closeToTray',
});

// Library-area color themes (renderer/styles/themes.css).
export const THEME = Object.freeze({
  SLATE: 'slate',
  OCEAN: 'ocean',
  FOREST: 'forest',
  PLUM: 'plum',
  EMBER: 'ember',
});
export const DEFAULT_THEME = THEME.SLATE;

// Which font renders Han characters shared by Chinese and Japanese (renderer/styles/base.css).
export const CJK_FONT = Object.freeze({
  YAHEI: 'yahei',
  MEIRYO: 'meiryo',
  YU_GOTHIC: 'yugothic',
});
export const DEFAULT_CJK_FONT = CJK_FONT.YAHEI;
export const DEFAULT_CLOSE_TO_TRAY = true;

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
  CATEGORIES: 'CATEGORIES',
  ALBUM_DETAIL: 'ALBUM_DETAIL',
  ARTISTS: 'ARTISTS',
  ARTIST_DETAIL: 'ARTIST_DETAIL',
  TRACKS: 'TRACKS',
  SEARCH: 'SEARCH',
  PLAYLIST: 'PLAYLIST',
  LIBRARIES: 'LIBRARIES',
  SETTINGS: 'SETTINGS',
  SCAN_ERRORS: 'SCAN_ERRORS',
  HEALTH: 'HEALTH',
  SINGLES: 'SINGLES',
  SCAN_RULES: 'SCAN_RULES',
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
  CHANGE_COVER: 'CHANGE_COVER',
  MOVE_TO_CATEGORY: 'MOVE_TO_CATEGORY',
  CATEGORY_NAME: 'CATEGORY_NAME',
  RESET_DATA: 'RESET_DATA',
});

export const ALBUM_CARD_WIDTH = 180;
export const ALBUM_CARD_EXTRA_HEIGHT = 74;
export const ALBUM_GRID_GAP = 20;
export const ALBUM_GRID_OVERSCAN = 3;
// Albums / Categories: cover wall or one row per album (setting ui.albumLayout).
export const ALBUM_LAYOUT = Object.freeze({
  GRID: 'grid',
  LIST: 'list',
});
export const DEFAULT_ALBUM_LAYOUT = ALBUM_LAYOUT.GRID;
export const ALBUM_LIST_ROW_HEIGHT = 52;
export const ALBUM_LIST_COVER_SIZE = 40;
export const ALBUM_LIST_OVERSCAN = 8;
export const TRACK_ROW_HEIGHT = 32;
export const TRACK_SECTION_HEIGHT = 40;
export const DISC_COVER_SIZE = 30;
export const ARTIST_ROW_HEIGHT = 40;
export const TRACK_LIST_OVERSCAN = 10;
export const TOAST_DURATION_MS = 4500;
export const DOUBLE_CLICK_DELAY_MS = 250;
// A drop's work waits for dragend (see renderer/util/dragSession.js); this caps the wait.
export const DRAG_END_FALLBACK_MS = 500;
// Box selection in track lists: start distance, auto-scroll zone at the edges, top speed per frame.
export const MARQUEE_THRESHOLD_PX = 4;
export const MARQUEE_SCROLL_EDGE_PX = 40;
export const MARQUEE_SCROLL_MAX_PX = 18;
export const QUEUE_ITEM_HEIGHT = 52;
export const TOAST_MAX_VISIBLE = 4;
export const UNKNOWN_DURATION_TEXT = '--:--';

// Keys for view state kept across navigation for the session (useSessionState).
export const SESSION_STATE = Object.freeze({
  ALBUM_SORT: 'albums.sort',
  TRACK_SORT: 'tracks.sort',
  HEALTH_OPEN: 'health.open',
  SCAN_RULES_TAB: 'scanRules.tab',
});
