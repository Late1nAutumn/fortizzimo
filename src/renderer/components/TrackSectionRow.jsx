import './TrackSectionRow.css';
import { TRACK_SECTION_HEIGHT } from '../../shared/constants/index.js';

// Group header inside a virtualized TrackTable (disc number, album name...).
export default function TrackSectionRow({ label, sub, offset }) {
  return (
    <div className="track-section-row" style={{ transform: `translateY(${offset}px)`, '--track-section-height': `${TRACK_SECTION_HEIGHT}px` }}>
      <span className="track-section-label ellipsis">{label}</span>
      {sub && <span className="track-section-sub muted ellipsis">{sub}</span>}
    </div>
  );
}
