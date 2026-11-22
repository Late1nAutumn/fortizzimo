import { useEffect, useMemo, useRef } from 'react';
import './MediaSessionBridge.css';
import { PLAYER_STATUS } from '../../shared/constants/index.js';
import { usePlayerStore, player } from '../stores/playerStore.js';

const SILENCE_SAMPLE_RATE = 8000;
const SILENCE_SECONDS = 1;

// A 1 s, 8 kHz, 8-bit mono silent WAV. Chromium only exposes the media session (SMTC,
// media keys) while a media element is playing, so we loop this muted-content clip.
function silentWavDataUrl() {
  const n = SILENCE_SAMPLE_RATE * SILENCE_SECONDS;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, SILENCE_SAMPLE_RATE, true);
  v.setUint32(28, SILENCE_SAMPLE_RATE, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  w(36, 'data');
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  let bin = '';
  new Uint8Array(buf).forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return 'data:audio/wav;base64,' + btoa(bin);
}

// Bridges player state to navigator.mediaSession (FR-57, design §5.7).
export default function MediaSessionBridge() {
  const audioRef = useRef(null);
  const src = useMemo(silentWavDataUrl, []);
  const status = usePlayerStore((s) => s.status);
  const track = usePlayerStore((s) => s.track);
  const artwork = usePlayerStore((s) => s.artworkDataUrl);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    ms.setActionHandler('play', () => player.play());
    ms.setActionHandler('pause', () => player.pause());
    ms.setActionHandler('stop', () => player.stop());
    ms.setActionHandler('previoustrack', () => player.prev());
    ms.setActionHandler('nexttrack', () => player.next());
    ms.setActionHandler('seekto', (d) => d.seekTime != null && player.seek(d.seekTime));
  }, []);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    ms.metadata = track
      ? new window.MediaMetadata({
          title: track.title || '',
          artist: track.artist || '',
          album: track.album || '',
          artwork: artwork ? [{ src: artwork, sizes: '320x320', type: 'image/webp' }] : [],
        })
      : null;
  }, [track, artwork]);

  useEffect(() => {
    const ms = navigator.mediaSession;
    const a = audioRef.current;
    if (!a) return;
    if (status === PLAYER_STATUS.PLAYING) {
      a.play().catch(() => {});
      if (ms) ms.playbackState = 'playing';
    } else {
      a.pause();
      if (ms) ms.playbackState = status === PLAYER_STATUS.PAUSED ? 'paused' : 'none';
    }
  }, [status]);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms?.setPositionState || !durationSec || durationSec <= 0) return;
    try {
      ms.setPositionState({ duration: durationSec, position: Math.min(positionSec || 0, durationSec), playbackRate: 1 });
    } catch {
      // ignore invalid state during transitions
    }
  }, [positionSec, durationSec]);

  return <audio ref={audioRef} className="media-session-audio" src={src} loop />;
}
