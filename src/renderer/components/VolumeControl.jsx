import './VolumeControl.css';
import { VOLUME_MIN, VOLUME_MAX } from '../../shared/constants/index.js';
import { usePlayerStore, player } from '../stores/playerStore.js';
import IconVolume from '../icons/IconVolume.jsx';
import IconMute from '../icons/IconMute.jsx';

export default function VolumeControl({ volume, muted }) {
  const setLocal = usePlayerStore((s) => s.setLocalVolume);
  const pct = muted ? 0 : volume;
  return (
    <div className="volume-control">
      <button className="icon-btn" onClick={() => player.setMute(!muted)} title={muted ? 'Unmute' : 'Mute'}>
        {muted ? <IconMute /> : <IconVolume />}
      </button>
      <input
        className="volume-range"
        type="range"
        min={VOLUME_MIN}
        max={VOLUME_MAX}
        value={volume}
        style={{ '--seek-pct': `${pct}%` }}
        onChange={(e) => {
          const v = Number(e.target.value);
          setLocal(v);
          player.setVolume(v);
        }}
        title={`Volume ${volume}%`}
      />
      <span className="volume-value">{volume}</span>
    </div>
  );
}
