import clsx from 'clsx';
import './QualityBadge.css';
import { QUALITY_TIER, QUALITY_TIER_LABEL } from '../../shared/constants/index.js';

// "Hi-Res" / "Lossless" tag with the full stream details as tooltip; nothing for lossy files.
export default function QualityBadge({ quality, className }) {
  if (!quality || quality.tier === QUALITY_TIER.LOSSY) return null;
  return (
    <span
      className={clsx('quality-badge', quality.tier === QUALITY_TIER.HI_RES && 'quality-badge--hires', className)}
      title={`${quality.label} · ${quality.detail}`}
    >
      {QUALITY_TIER_LABEL[quality.tier]}
    </span>
  );
}
