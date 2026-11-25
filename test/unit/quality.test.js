import { describe, it, expect } from 'vitest';
import { describeQuality, summarizeQuality } from '../../src/shared/quality.js';
import { QUALITY_TIER } from '../../src/shared/constants/index.js';

describe('audio quality labels', () => {
  it('classifies lossless CD, hi-res and lossy files', () => {
    expect(describeQuality({ format: 'flac', codec: 'FLAC', sampleRate: 44100, bitDepth: 16, channels: 2 })).toMatchObject({
      tier: QUALITY_TIER.LOSSLESS, label: 'FLAC 16/44.1',
    });
    expect(describeQuality({ format: 'flac', codec: 'FLAC', sampleRate: 96000, bitDepth: 24 })).toMatchObject({
      tier: QUALITY_TIER.HI_RES, label: 'FLAC 24/96',
    });
    expect(describeQuality({ format: 'wav', codec: 'PCM', sampleRate: 48000, bitDepth: 16 }).tier).toBe(QUALITY_TIER.LOSSLESS);
    expect(describeQuality({ format: 'tta', codec: 'tta', sampleRate: 44100 })).toMatchObject({
      tier: QUALITY_TIER.LOSSLESS, label: 'TTA 44.1k',
    });
    // AAC reports a nominal 16 bit depth; lossy files show bitrate instead.
    expect(describeQuality({ format: 'mp4', codec: 'MPEG-4/AAC', sampleRate: 48000, bitDepth: 16, bitrate: 196000 })).toMatchObject({
      tier: QUALITY_TIER.LOSSY, label: 'MP4 196k',
    });
    expect(describeQuality({ format: 'mp3', codec: 'MPEG 1 Layer 3', bitrate: 320000 }).label).toBe('MP3 320k');
  });

  it('summarizes an album', () => {
    const t = (fmt, bd, sr) => ({ format: fmt, bitDepth: bd, sampleRate: sr, quality: describeQuality({ format: fmt, codec: fmt, bitDepth: bd, sampleRate: sr }) });
    expect(summarizeQuality([t('flac', 16, 44100), t('flac', 16, 44100)])).toBe('FLAC 16/44.1');
    expect(summarizeQuality([t('flac', 16, 44100), t('flac', 24, 96000)])).toBe('FLAC 16–24 bit');
    expect(summarizeQuality([t('flac', 16, 44100), t('wav', 16, 44100)])).toBe('Mixed');
    expect(summarizeQuality([])).toBe('');
  });
});
