import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import './SeekBar.css';
import { player } from '../stores/playerStore.js';
import { formatDuration } from '../util/format.js';
import { SEEK_SETTLE_TIMEOUT_MS, SEEK_SETTLE_TOLERANCE_SEC } from '../../shared/constants/index.js';

// Track-relative seek bar (FR-32): range is 0..track duration even for CUE tracks.
// Pointer capture makes the release register even when the mouse leaves the bar.
// After release the thumb holds the target until mpv reports a nearby position, so it never
// snaps back to the old spot while the seek is still running.
export default function SeekBar({ positionSec, durationSec, disabled, waiting }) {
  const [drag, setDrag] = useState(null);
  const [target, setTarget] = useState(null);
  const dragRef = useRef(null);
  const dur = durationSec && durationSec > 0 ? durationSec : 0;
  const pos = drag ?? target ?? Math.min(positionSec || 0, dur || Infinity);
  const pct = dur ? (pos / dur) * 100 : 0;

  useEffect(() => {
    if (target != null && Math.abs((positionSec || 0) - target) <= SEEK_SETTLE_TOLERANCE_SEC) setTarget(null);
  }, [positionSec, target]);

  useEffect(() => {
    if (target == null) return undefined;
    const timer = setTimeout(() => setTarget(null), SEEK_SETTLE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [target]);

  useEffect(() => setTarget(null), [durationSec]);

  const update = (v) => {
    dragRef.current = v;
    setDrag(v);
  };
  const commit = () => {
    const v = dragRef.current;
    if (v != null) {
      setTarget(v);
      player.seek(v);
    }
    dragRef.current = null;
    setDrag(null);
  };

  return (
    <div className="seek-bar">
      <span className="seek-bar-time">{formatDuration(pos)}</span>
      <input
        className={clsx('seek-bar-range', waiting && 'seek-bar-range--waiting')}
        type="range"
        min={0}
        max={dur || 1}
        step={0.1}
        value={pos}
        disabled={disabled || !dur}
        style={{ '--seek-pct': `${pct}%` }}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onChange={(e) => update(Number(e.target.value))}
        onPointerUp={commit}
        onPointerCancel={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <span className="seek-bar-time">{formatDuration(dur || null)}</span>
    </div>
  );
}
