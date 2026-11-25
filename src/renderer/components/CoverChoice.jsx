import { useState } from 'react';
import clsx from 'clsx';
import './CoverChoice.css';

// One candidate image in "Change Cover"; hidden when the image cannot be loaded.
export default function CoverChoice({ item, selected, onSelect }) {
  const [size, setSize] = useState(null);
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <button className={clsx('cover-choice', selected && 'cover-choice--selected')} onClick={onSelect} title={item.relPath}>
      <span className="cover-choice-frame">
        <img
          className="cover-choice-img"
          src={item.url}
          alt=""
          loading="lazy"
          onLoad={(e) => setSize(`${e.currentTarget.naturalWidth} x ${e.currentTarget.naturalHeight}`)}
          onError={() => setFailed(true)}
        />
      </span>
      <span className="cover-choice-name ellipsis">{item.name}</span>
      <span className="cover-choice-size muted">{item.current ? 'Current' : size || ''}</span>
    </button>
  );
}
