import './AvailabilityBadge.css';
import { AVAILABILITY } from '../../shared/constants/index.js';
import IconOffline from '../icons/IconOffline.jsx';
import IconMissing from '../icons/IconMissing.jsx';

// Offline / missing marker for tracks and playlist entries (FR-7, FR-78).
export default function AvailabilityBadge({ availability }) {
  if (availability === AVAILABILITY.OFFLINE) {
    return (
      <span className="availability-badge availability-badge--offline" title="Library offline">
        <IconOffline size={12} />
      </span>
    );
  }
  if (availability === AVAILABILITY.MISSING) {
    return (
      <span className="availability-badge availability-badge--missing" title="File missing">
        <IconMissing size={12} />
      </span>
    );
  }
  return null;
}
