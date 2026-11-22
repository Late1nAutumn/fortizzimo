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

export const CUE_CANDIDATE_ENCODINGS = Object.freeze([
  'shift_jis', 'gb18030', 'big5', 'euc-jp', 'euc-kr', 'windows-1252',
]);
export const CJK_ENCODINGS = Object.freeze(['shift_jis', 'gb18030', 'big5', 'euc-jp', 'euc-kr']);
export const USER_SELECTABLE_ENCODINGS = Object.freeze([
  'utf8', 'utf16le', 'shift_jis', 'gb18030', 'big5', 'euc-jp', 'euc-kr', 'windows-1252',
]);
