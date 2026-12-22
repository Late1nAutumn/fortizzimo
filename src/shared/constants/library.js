// Library, scanning, grouping and remap tuning.

export const ROOT_MODE = Object.freeze({
  ABSOLUTE: 'absolute',
  APP_VOLUME: 'app_volume',
});

export const LIBRARY_STATUS = Object.freeze({
  ONLINE: 'online',
  OFFLINE: 'offline',
});

export const REMAP_HINT = Object.freeze({
  NO_MATCH: 'no_match',
  MULTIPLE_MATCHES: 'multiple_matches',
  PATH_MISSING: 'path_missing',
  VERIFY_FAILED: 'verify_failed',
  HELPER_UNAVAILABLE: 'helper_unavailable',
});

export const AVAILABILITY = Object.freeze({
  AVAILABLE: 'available',
  OFFLINE: 'offline',
  MISSING: 'missing',
});

// Bump when tag reading / text repair changes: the next scan re-reads every file once.
export const SCAN_PARSER_VERSION = 3;
// Per-library settings key (+ library id) holding the parser version the library was last read with.
export const SCAN_PARSER_VERSION_KEY_PREFIX = 'scan.parserVersion.';

export const SCAN_MODE = Object.freeze({
  INCREMENTAL: 'incremental',
  FULL: 'full',
});

export const SCAN_STATUS = Object.freeze({
  RUNNING: 'running',
  DONE: 'done',
  CANCELLED: 'cancelled',
  FAILED: 'failed',
});

export const SCAN_PHASE = Object.freeze({
  WALK: 'walk',
  DIFF: 'diff',
  PARSE: 'parse',
  REMOVE: 'remove',
  GROUP: 'group',
  COVERS: 'covers',
  SEARCH: 'search',
});

export const SCAN_ERROR_STAGE = Object.freeze({
  WALK: 'walk',
  TAGS: 'tags',
  CUE_PARSE: 'cue_parse',
  CUE_FILE_REF: 'cue_file_ref',
  CUE_DUPLICATE: 'cue_duplicate',
  COVER: 'cover',
  THUMB: 'thumb',
});

// files.parse_status. VIDEO: the file has a video stream (PV / MV); kept so it is not re-read, never a track.
export const FILE_PARSE_STATUS = Object.freeze({
  OK: 'ok',
  ERROR: 'error',
  VIDEO: 'video',
});

export const SEVERITY = Object.freeze({
  ERROR: 'error',
  INFO: 'info',
});

export const CUE_STATUS = Object.freeze({
  ACTIVE: 'active',
  REJECTED_DUPLICATE: 'rejected_duplicate',
  ERROR: 'error',
});

export const COVER_SRC_KIND = Object.freeze({
  FOLDER: 'folder',
  EMBEDDED: 'embedded',
});

export const SCAN_IO_CONCURRENCY = 2;
export const SCAN_PROGRESS_THROTTLE_MS = 200;
export const SCAN_RUNS_KEPT = 3;
export const STATUS_STAT_TIMEOUT_MS = 2000;

export const CUE_MOJIBAKE_MAX = 0.15;
export const CUE_FRAMES_PER_SECOND = 75;

export const DISC_DIR_RE = /^(?:cd|disc|disk)[\s._-]*\d{1,2}\b.*$/i;
// Disc marker at the end of an album title: "X (Disc 1)", "X Disc.2", "X [CD3]", "X - DISC1".
export const DISC_SUFFIX_RE = /[\s_~:\-]*[(\[{（【]?\s*(?:disc|disk|cd)\s*[.#_-]?\s*(\d{1,2})\s*[)\]}）】]?\s*$/i;
// "X (Crèer disc)", "X Bonus Disc": a word followed by disc/disk at the end (W-DISC-IN-TITLE).
export const DISC_WORD_SUFFIX_RE = /[\s(\[（【]\S+\s+(?:disc|disk)\s*[)\]）】]?\s*$/i;
export const TRACK_PREFIX_RE = /^\d{1,3}(?:[\s._)\]-]|$)/;
export const FILENAME_ARTIST_TITLE_RE = /^(.+?)\s*(?:\s-\s|\+-\+|\s–\s)\s*(.+)$/;
export const ALBUM_DIR_MIN_FILES = 2;
export const SORT_DISC_PAD = 3;
export const SORT_TRACK_PAD = 4;
export const SORT_SUB_PAD = 3;
export const SORT_NO_TRACK_NO = 9999;
export const ALBUM_DIR_TRACKNO_RATIO = 0.5;

export const VARIOUS_ARTISTS = 'Various Artists';
export const UNKNOWN_ARTIST = 'Unknown Artist';
export const UNKNOWN_ALBUM = 'Unknown Album';
export const GROUP_KEY_SEP = '\u0001';
export const SINGLE_GROUP_PREFIX = 'single';

export const THUMB_SIZES = Object.freeze([320, 512]);
export const THUMB_SMALL = 320;
export const THUMB_LARGE = 512;
export const THUMB_WEBP_QUALITY = 78;
// Bump when thumbnails must be rebuilt from their sources (2: EXIF orientation applied).
export const THUMB_VERSION = 2;

export const REMAP_SAMPLE_SIZE = 30;
export const REMAP_VERIFY_RATIO = 0.8;
export const REMAP_VERIFY_CONCURRENCY = 8;
export const REMAP_ACCESS_TIMEOUT_MS = 2000;
export const DRIVE_CHANGE_DEBOUNCE_MS = 1500;
export const OFFLINE_POLL_FALLBACK_MS = 10000;

export const LONG_PATH_THRESHOLD = 240;

/** Tooltips for the buttons on the Libraries page. */
export const LIBRARY_ACTION_TIP = Object.freeze({
  RESCAN_ALL: 'Scan every online library for new, changed or removed files. Unchanged files are not re-read.',
  CHECK_DRIVES: "Check whether each library's drive is connected, and update its Online / Offline status. No files are scanned.",
  ADD: 'Add a music folder. You choose folders to exclude before the first scan. Files are only read, never changed.',
  SCAN: 'Scan this library for new, changed or removed files. Unchanged files are not re-read.',
  FULL_RESCAN: 'Re-read the tags and covers of every file in this library. Slower; use after editing tags with another program.',
  EXCLUSIONS: 'Choose subfolders this library skips when scanning.',
  REMAP: "Point this library to its folder's new location after a drive letter change or a move. Playlists and categories are kept.",
  REPORT: 'Show files that could not be read, and other notes, from the last scan.',
  RULES: 'How Fortizzimo reads folders, tags and covers: the full library standard to copy, and a flowchart of the scan.',
  HEALTH: 'Check this library against the library standard and list what does not comply.',
  REMOVE: 'Remove this library from Fortizzimo. Files on disk are not touched.',
});
