import { UNKNOWN_DURATION_TEXT } from '../../shared/constants/index.js';

export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return UNKNOWN_DURATION_TEXT;
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function formatDate(ms) {
  if (!ms) return 'Never';
  return new Date(ms).toLocaleString();
}

export function thumbUrl(hash, size) {
  return hash ? `fzimg://thumb/${size}/${hash}` : null;
}

export function trackCount(n) {
  return `${n} ${n === 1 ? 'track' : 'tracks'}`;
}
