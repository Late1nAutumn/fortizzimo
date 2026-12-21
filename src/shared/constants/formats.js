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

// Standard cover files (docs/library-standard.md S-COV-1/5): name and extension, in priority order.
export const COVER_NAME_RE = /^(cover|folder|front)\.(jpe?g|png|webp)$/i;
export const COVER_NAME_PRIORITY = Object.freeze(['cover', 'folder', 'front']);
export const COVER_EXT_PRIORITY = Object.freeze(['jpg', 'jpeg', 'png', 'webp']);
// Extensions accepted for a single's same-name image (S-COV-7).
export const SINGLE_COVER_EXT_RE = /\.(jpe?g|png|webp)$/i;
// Characters Windows forbids in file names; an album-name cover writes them as '_' (S-COV-7).
export const FILE_NAME_INVALID_RE = /[\/\\:*?"<>|]/g;
export const FILE_NAME_INVALID_REPLACEMENT = '_';
// Leading / trailing spaces and dots, which Windows drops from file names.
export const FILE_NAME_TRIM_RE = /^[\s.]+|[\s.]+$/g;
// Windows Media Player downloads (S-COV-2). Their Folder.jpg is ignored too.
export const WMP_ART_RE = /^albumart(?:small|_\{[0-9a-f-]+\}_(?:large|small))\.jpg$/i;
// Subfolders offered by Change Cover... (manual choice only; never picked automatically).
export const COVER_SUBDIR_RE = /^(scans|artwork|covers?|art|booklet|bk)$/i;
// Selected cover smaller than this (short side, px) -> W-COVER-SMALL.
export const COVER_MIN_SIDE = 300;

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
