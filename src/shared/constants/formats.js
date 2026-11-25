// File-type classification used by the scanner.

export const AUDIO_EXTENSIONS = Object.freeze([
  'mp3', 'wav', 'flac', 'ape', 'tta', 'tak', 'm4a', 'mp4', 'aac', 'ogg', 'oga', 'opus',
  'wv', 'wma', 'aiff', 'aif', 'aifc', 'mka', 'dsf', 'dff', 'mpc', 'ac3', 'dts', 'caf',
]);

export const CUE_EXTENSION = 'cue';

export const IMAGE_EXTENSIONS = Object.freeze(['jpg', 'jpeg', 'png', 'webp', 'bmp']);

// Formats music-metadata cannot read reliably; scanner falls back to mpv probing.
export const PROBE_FALLBACK_EXTENSIONS = Object.freeze(['tak', 'tta', 'ac3', 'dts']);

export const FILE_KIND = Object.freeze({
  AUDIO: 'audio',
  CUE: 'cue',
  IMAGE: 'image',
});

export const COVER_NAME_RE = /^(cover|folder|front|albumart.*)\.(jpe?g|png|webp|bmp)$/i;
export const COVER_NAME_PRIORITY = Object.freeze(['cover', 'folder', 'front', 'albumart']);
export const COVER_SUBDIR_RE = /^(scans|artwork|covers?|art|booklet)$/i;
// Loose-image ranking (coverPicker.rankLooseImages).
export const COVER_FRONT_HINT_RE = /front|jacket|cover|folder|ジャケ|表|封面/i;
export const COVER_NOT_FRONT_RE = /back|rear|inlay|inside|obi|tray|label|spine|booklet|lyric|裏|帯|(?:^|[^a-z])(?:cd|disc|disk)(?:[^a-z]|$)/i;
export const COVER_SQUARE_RATIO = 1.15;
export const COVER_WIDE_RATIO = 1.6;
export const COVER_SCORE = Object.freeze({
  FRONT_HINT: 3,
  NOT_FRONT: -4,
  SQUARE: 2,
  WIDE: -3,
  FIRST_NUMBER: 1,
  MAIN_DIR: 0.5,
});

export const CUE_CANDIDATE_ENCODINGS = Object.freeze([
  'shift_jis', 'gb18030', 'big5', 'euc-jp', 'euc-kr', 'windows-1252',
]);
export const CJK_ENCODINGS = Object.freeze(['shift_jis', 'gb18030', 'big5', 'euc-jp', 'euc-kr']);
export const USER_SELECTABLE_ENCODINGS = Object.freeze([
  'utf8', 'utf16le', 'shift_jis', 'gb18030', 'big5', 'euc-jp', 'euc-kr', 'windows-1252',
]);

// Audio quality tiers (track table, player bar, album header).
export const QUALITY_TIER = Object.freeze({
  HI_RES: 'HI_RES',
  LOSSLESS: 'LOSSLESS',
  LOSSY: 'LOSSY',
});
export const QUALITY_TIER_LABEL = Object.freeze({
  [QUALITY_TIER.HI_RES]: 'Hi-Res',
  [QUALITY_TIER.LOSSLESS]: 'Lossless',
  [QUALITY_TIER.LOSSY]: 'Lossy',
});
// Lossless above CD quality: more than 16 bit or more than 48 kHz.
export const HI_RES_MIN_BIT_DEPTH = 17;
export const HI_RES_MIN_SAMPLE_RATE = 48001;
// Codec names as reported by the tag reader (music-metadata), matched case-insensitively.
export const LOSSLESS_CODEC_PATTERN = /flac|pcm|alac|monkey|^ape$|wavpack|^wv$|tta|dsd|aiff/i;
