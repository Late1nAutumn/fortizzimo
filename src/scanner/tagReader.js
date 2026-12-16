import { parseFile } from 'music-metadata';
import { PROBE_FALLBACK_EXTENSIONS } from '../shared/constants/index.js';
import { repairLegacyFields, decodeRawFields } from './legacyText.js';
import { readRiffInfo } from './riffInfo.js';
import { readFlacCuesheet } from './flacCuesheetBlock.js';
import { mpvProbe } from './mpvProbe.js';

const PROBE_SET = new Set(PROBE_FALLBACK_EXTENSIONS);
const REPAIRABLE = Object.freeze(['title', 'artist', 'album', 'albumArtist', 'genre']);
// These tag formats store 8-bit text without a declared encoding; it may really be
// GBK / Shift-JIS (FR-39). 'exif' is music-metadata's name for RIFF INFO (WAV) tags.
const LEGACY_TAG_TYPES = Object.freeze(['ID3v1', 'ID3v2.2', 'ID3v2.3', 'exif', 'AIFF']);

function firstString(v) {
  if (v == null) return null;
  if (Array.isArray(v)) return v.length ? String(v[0]) : null;
  const s = String(v).trim();
  return s || null;
}

function findNativeCue(native) {
  for (const tagType of Object.keys(native || {})) {
    for (const t of native[tagType]) {
      if (String(t.id).toUpperCase() === 'CUESHEET' && typeof t.value === 'string') return t.value;
    }
  }
  return null;
}

function fromMusicMetadata(mm) {
  const c = mm.common;
  const f = mm.format;
  const fields = {
    title: firstString(c.title),
    artist: firstString(c.artist) || firstString(c.artists),
    album: firstString(c.album),
    albumArtist: firstString(c.albumartist),
    genre: firstString(c.genre),
  };
  const legacy = Object.keys(mm.native || {}).some((k) => LEGACY_TAG_TYPES.includes(k));
  // W-LEGACY-ENCODING: 8-bit text in a tag format without a declared encoding.
  const legacyText = legacy && Object.values(fields).some((v) => v && /[^\x00-\x7f]/.test(v)) ? 1 : 0;
  // Unicode tag formats (Vorbis, APEv2, ID3v2.4, MP4) can still hold double-encoded text;
  // only dense mojibake is repaired there.
  const repaired = repairLegacyFields(fields, { strict: !legacy }).fields;
  return {
    durationSec: f.duration ?? null,
    codec: f.codec || null,
    container: f.container || null,
    sampleRate: f.sampleRate ?? null,
    bitDepth: f.bitsPerSample ?? null,
    channels: f.numberOfChannels ?? null,
    bitrate: f.bitrate ? Math.round(f.bitrate) : null,
    tags: {
      ...repaired,
      trackNo: c.track?.no ?? null,
      trackTotal: c.track?.of ?? null,
      discNo: c.disk?.no ?? null,
      discTotal: c.disk?.of ?? null,
      discSubtitle: firstString(c.discsubtitle),
      year: c.year ?? null,
      compilation: c.compilation ? 1 : null,
    },
    hasEmbeddedCover: false,
    // Containers like mp4 / ogg / asf may hold video (PV, MV); such files are not music tracks.
    hasVideo: !!f.hasVideo,
    embeddedCue: findNativeCue(mm.native),
    legacyText,
  };
}

/**
 * Read tags and audio properties (design §3.2 tagReader). Falls back to mpv probing (FR-14a).
 * @param {string} absPath
 * @param {string} ext
 * @param {{mpvConsolePath: string|null}} opts
 */
export async function readTags(absPath, ext, { mpvConsolePath } = {}) {
  let result = null;
  let mmError = null;
  if (!PROBE_SET.has(ext)) {
    try {
      const mm = await parseFile(absPath, { skipCovers: true, duration: false, includeChapters: false });
      result = fromMusicMetadata(mm);
      if (ext === 'wav') await applyRiffInfo(absPath, mm, result);
      // Cover presence check without decoding: music-metadata lists pictures only when not skipped.
      result.hasEmbeddedCover = null;
    } catch (e) {
      mmError = e;
    }
  }
  if (!result || result.durationSec == null) {
    if (mpvConsolePath) {
      try {
        const probed = await mpvProbe(mpvConsolePath, absPath);
        if (result) {
          result.durationSec = probed.durationSec;
          result.codec ||= probed.codec;
          if (!result.embeddedCue) result.embeddedCue = probed.embeddedCue;
        } else {
          result = probed;
          result.tags = { ...result.tags, ...repairLegacyFields(pick(result.tags, REPAIRABLE)).fields };
        }
      } catch (e) {
        if (!result) throw mmError || e;
      }
    } else if (!result) {
      throw mmError || new Error('Unsupported file');
    }
  }
  if (ext === 'flac' && !result.embeddedCue) {
    try {
      result.embeddedCue = await readFlacCuesheet(absPath);
    } catch {
      // ignore: no cuesheet block
    }
  }
  return result;
}

// WAV: decode RIFF INFO from the raw bytes when it is the only tag source (see riffInfo.js).
async function applyRiffInfo(absPath, mm, result) {
  const types = Object.keys(mm.native || {});
  if (!types.includes('exif') || types.some((t) => t.startsWith('ID3'))) return;
  try {
    const raw = await readRiffInfo(absPath);
    if (!raw) return;
    const decoded = decodeRawFields(raw);
    for (const [k, v] of Object.entries(decoded)) if (v.trim()) result.tags[k] = v.trim();
  } catch {
    // keep music-metadata's values
  }
}

function pick(obj, keys) {
  const o = {};
  for (const k of keys) o[k] = obj[k] ?? null;
  return o;
}
