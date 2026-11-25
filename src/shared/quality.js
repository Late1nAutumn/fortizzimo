import { QUALITY_TIER, HI_RES_MIN_BIT_DEPTH, HI_RES_MIN_SAMPLE_RATE, LOSSLESS_CODEC_PATTERN } from './constants/index.js';

const khz = (hz) => String(Math.round(hz / 100) / 10); // 44100 -> "44.1", 96000 -> "96"

/**
 * Audio quality of a file, from the scanned stream properties.
 * @param {{format?:string, codec?:string, sampleRate?:number, bitDepth?:number, channels?:number, bitrate?:number}} f
 * @returns {{tier:string, label:string, detail:string}} label e.g. "FLAC 24/96", "MP3 320k"; detail for tooltips
 */
export function describeQuality({ format, codec, sampleRate, bitDepth, channels, bitrate }) {
  const fmt = String(format || codec || '').toUpperCase();
  const lossless = LOSSLESS_CODEC_PATTERN.test(codec || '') || LOSSLESS_CODEC_PATTERN.test(format || '');
  const kbps = bitrate ? Math.round(bitrate / 1000) : null;
  let tier = QUALITY_TIER.LOSSY;
  if (lossless) {
    const hiRes = (bitDepth || 0) >= HI_RES_MIN_BIT_DEPTH || (sampleRate || 0) >= HI_RES_MIN_SAMPLE_RATE;
    tier = hiRes ? QUALITY_TIER.HI_RES : QUALITY_TIER.LOSSLESS;
  }
  let spec = '';
  if (lossless) {
    if (bitDepth && sampleRate) spec = `${bitDepth}/${khz(sampleRate)}`;
    else if (sampleRate) spec = `${khz(sampleRate)}k`;
  } else if (kbps) {
    spec = `${kbps}k`;
  }
  const detail = [
    codec || fmt,
    lossless && bitDepth ? `${bitDepth} bit` : null,
    sampleRate ? `${khz(sampleRate)} kHz` : null,
    channels ? `${channels} ch` : null,
    kbps ? `${kbps} kbps` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return { tier, label: spec ? `${fmt} ${spec}` : fmt, detail };
}

/**
 * Summary for a set of tracks (album header): "FLAC 16/44.1" when uniform, else a range.
 * @param {Array<{quality?:{label:string}, format?:string, bitDepth?:number, sampleRate?:number}>} tracks
 */
export function summarizeQuality(tracks) {
  const labels = [...new Set(tracks.map((t) => t.quality?.label).filter(Boolean))];
  if (labels.length <= 1) return labels[0] || '';
  const formats = [...new Set(tracks.map((t) => String(t.format || '').toUpperCase()))];
  const depths = tracks.map((t) => t.bitDepth).filter(Boolean);
  const head = formats.length === 1 ? formats[0] : 'Mixed';
  if (formats.length === 1 && depths.length) {
    const lo = Math.min(...depths);
    const hi = Math.max(...depths);
    if (lo !== hi) return `${head} ${lo}–${hi} bit`;
  }
  return head;
}
