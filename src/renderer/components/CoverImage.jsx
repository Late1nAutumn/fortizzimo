import { useEffect, useState } from 'react';
import clsx from 'clsx';
import './CoverImage.css';
import { THUMB_SMALL, THUMB_LARGE } from '../../shared/constants/index.js';
import { thumbUrl } from '../util/format.js';
import IconMusic from '../icons/IconMusic.jsx';

const PLACEHOLDER_ICON_RATIO = 0.35;

function useDpr() {
  const [dpr, setDpr] = useState(window.devicePixelRatio || 1);
  useEffect(() => {
    const mq = window.matchMedia(`(resolution: ${dpr}dppx)`);
    const onChange = () => setDpr(window.devicePixelRatio || 1);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [dpr]);
  return dpr;
}

// Album art with DPI-aware thumbnail tier (FR-42) and a placeholder.
export default function CoverImage({ hash, displaySize, className, forceLarge = false }) {
  const dpr = useDpr();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [hash]);
  const size = forceLarge || displaySize * dpr > THUMB_SMALL ? THUMB_LARGE : THUMB_SMALL;
  const src = thumbUrl(hash, size);
  if (!src || failed) {
    return (
      <div className={clsx('cover-image', 'cover-image--placeholder', className)}>
        <IconMusic size={Math.round(displaySize * PLACEHOLDER_ICON_RATIO)} />
      </div>
    );
  }
  return (
    <img
      className={clsx('cover-image', className)}
      src={src}
      loading="lazy"
      decoding="async"
      draggable={false}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}
