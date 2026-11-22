import { parseFile } from 'music-metadata';
import { PROBE_FALLBACK_EXTENSIONS } from '../shared/constants/index.js';
import { repairLegacyFields } from './legacyText.js';
import { readFlacCuesheet } from './flacCuesheetBlock.js';
import { mpvProbe } from './mpvProbe.js';

const PROBE_SET = new Set(PROBE_FALLBACK_EXTENSIONS);
const REPAIRABLE = Object.freeze(['title', 'artist', 'album', 'albumArtist', 'genre']);
// Only these tag formats store legacy 8-bit text that may really be GBK/Shift-JIS (FR-39).
const LEGACY_TAG_TYPES = Object.freeze(['ID3v1', 'ID3v2.2', 'ID3v2.3']);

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
  const repaired = legacy ? repairLegacyFields(fields).fields : fields;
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
      year: c.year ?? null,
      compilation: c.compilation ? 1 : null,
    },
    hasEmbeddedCover: false,
    embeddedCue: findNativeCue(mm.native),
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

function pick(obj, keys) {
  const o = {};
  for (const k of keys) o[k] = obj[k] ?? null;
  return o;
}
