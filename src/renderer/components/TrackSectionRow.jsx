import './TrackSectionRow.css';
import { TRACK_SECTION_HEIGHT, DISC_COVER_SIZE } from '../../shared/constants/index.js';
import CoverImage from './CoverImage.jsx';

// Group header inside a virtualized TrackTable (disc number, album name...), with an optional cover.
export default function TrackSectionRow({ label, sub, coverHash, offset }) {
  return (
    <div
      className="track-section-row"
      style={{ transform: `translateY(${offset}px)`, '--track-section-height': `${TRACK_SECTION_HEIGHT}px`, '--disc-cover-size': `${DISC_COVER_SIZE}px` }}
    >
      {coverHash && <CoverImage className="track-section-cover" hash={coverHash} displaySize={DISC_COVER_SIZE} />}
      <span className="track-section-label ellipsis">{label}</span>
      {sub && <span className="track-section-sub muted ellipsis">{sub}</span>}
    </div>
  );
}
