// Library Health check (docs/library-standard.md). Codes and rule ids mirror the document.

export const HEALTH_STANDARD_VERSION = 1;

export const HEALTH_CODE = Object.freeze({
  DIR_MULTI_ALBUM: 'W-DIR-MULTI-ALBUM',
  ALBUM_SPLIT_DIRS: 'W-ALBUM-SPLIT-DIRS',
  DISC_IN_TITLE: 'W-DISC-IN-TITLE',
  DISC_DIR_MISMATCH: 'W-DISC-DIR-MISMATCH',
  DISC_TRACK_DUP: 'W-DISC-TRACK-DUP',
  DISC_SUBTITLE_MIXED: 'W-DISC-SUBTITLE-MIXED',
  NO_ALBUM: 'W-NO-ALBUM',
  NO_TITLE: 'W-NO-TITLE',
  NO_ARTIST: 'W-NO-ARTIST',
  NO_TRACKNO: 'W-NO-TRACKNO',
  ALBUM_FIELD_MIXED: 'W-ALBUM-FIELD-MIXED',
  LEGACY_ENCODING: 'W-LEGACY-ENCODING',
  MOJIBAKE: 'W-MOJIBAKE',
  NO_COVER: 'W-NO-COVER',
  COVER_NAME: 'W-COVER-NAME',
  COVER_WMP: 'W-COVER-WMP',
  COVER_SMALL: 'W-COVER-SMALL',
  CUE_MISSING_FILE: 'W-CUE-MISSING-FILE',
  CUE_ORPHAN_AUDIO: 'W-CUE-ORPHAN-AUDIO',
  VIDEO_FILE: 'W-VIDEO-FILE',
});

// Rule each warning points to, and a short title for the report / Health page.
export const HEALTH_CODE_INFO = Object.freeze({
  'W-DIR-MULTI-ALBUM': { rule: 'S-DIR-1', title: 'Several albums in one folder' },
  'W-ALBUM-SPLIT-DIRS': { rule: 'S-DIR-2', title: 'Album spread over several folders' },
  'W-DISC-IN-TITLE': { rule: 'S-DISC-5', title: 'Disc number in album title' },
  'W-DISC-DIR-MISMATCH': { rule: 'S-DISC-2', title: 'Disc folder and DISCNUMBER disagree' },
  'W-DISC-TRACK-DUP': { rule: 'S-DISC-7', title: 'Duplicate disc / track number' },
  'W-DISC-SUBTITLE-MIXED': { rule: 'S-DISC-4', title: 'Mixed disc subtitles' },
  'W-NO-ALBUM': { rule: 'S-GEN-2', title: 'Missing ALBUM tag' },
  'W-NO-TITLE': { rule: 'S-TAG-1', title: 'Missing TITLE tag' },
  'W-NO-ARTIST': { rule: 'S-TAG-1', title: 'Missing ARTIST tag' },
  'W-NO-TRACKNO': { rule: 'S-TAG-1', title: 'Missing TRACKNUMBER tag' },
  'W-ALBUM-FIELD-MIXED': { rule: 'S-TAG-1', title: 'Album fields written differently' },
  'W-LEGACY-ENCODING': { rule: 'S-ENC-1', title: 'Non-Unicode tags' },
  'W-MOJIBAKE': { rule: 'S-ENC-3', title: 'Garbled text' },
  'W-NO-COVER': { rule: 'S-COV-1', title: 'No cover' },
  'W-COVER-NAME': { rule: 'S-COV-1', title: 'Cover file not named cover.jpg' },
  'W-COVER-WMP': { rule: 'S-COV-2', title: 'Windows Media Player leftovers' },
  'W-COVER-SMALL': { rule: 'S-COV-3', title: 'Cover too small' },
  'W-CUE-MISSING-FILE': { rule: 'S-CUE-2', title: 'CUE points to a missing file' },
  'W-CUE-ORPHAN-AUDIO': { rule: 'S-CUE-1', title: 'Long audio file without CUE' },
  'W-VIDEO-FILE': { rule: 'S-GEN-5', title: 'Video files in the library' },
});

export const HEALTH_ACTION = Object.freeze({
  COPY: 'copy',
  RENAME: 'rename',
  SET_TAG: 'set-tag',
  DELETE: 'delete',
  MANUAL: 'manual',
});

export const HEALTH_SEVERITY = 'warning';
export const HEALTH_EXPORT_FORMAT = Object.freeze({ JSON: 'json', MARKDOWN: 'md' });

// W-CUE-ORPHAN-AUDIO: a whole-disc image is at least this long.
export const CUE_IMAGE_MIN_SEC = 20 * 60;
// W-MOJIBAKE: Latin-1 supplement characters (count and share of letters) typical of mis-decoded CJK.
export const MOJIBAKE_MIN_LATIN1_CHARS = 3;
export const MOJIBAKE_MIN_LATIN1_RATIO = 0.25;
// W-COVER-NAME: stems that look like a front cover scan (suggest copying to cover.jpg).
export const FRONT_SCAN_HINT_RE = /front|jacket|cover|folder|ジャケ|封面/i;
export const NOT_FRONT_SCAN_RE = /back|rear|inlay|obi|tray|spine|booklet|lyric|(?:^|[^a-z])(?:cd|disc|disk)\d*(?:[^a-z]|$)/i;
// Files listed per finding at most (the rest is counted).
export const HEALTH_MAX_LISTED = 20;
