import { useRef, useState } from 'react';
import './SeekBar.css';
import { player } from '../stores/playerStore.js';
import { formatDuration } from '../util/format.js';

// Track-relative seek bar (FR-32): range is 0..track duration even for CUE tracks.
// Pointer capture makes the release register even when the mouse leaves the bar.
export default function SeekBar({ positionSec, durationSec, disabled }) {
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  const dur = durationSec && durationSec > 0 ? durationSec : 0;
  const pos = drag ?? Math.min(positionSec || 0, dur || Infinity);
  const pct = dur ? (pos / dur) * 100 : 0;

  const update = (v) => {
    dragRef.current = v;
    setDrag(v);
  };
  const commit = () => {
    if (dragRef.current != null) player.seek(dragRef.current);
    dragRef.current = null;
    setDrag(null);
  };

  return (
    <div className="seek-bar">
      <span className="seek-bar-time">{formatDuration(pos)}</span>
      <input
        className="seek-bar-range"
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
