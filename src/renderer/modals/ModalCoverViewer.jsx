import { useState } from 'react';
import './ModalCoverViewer.css';
import { CH } from '../../shared/channels.js';
import { THUMB_LARGE } from '../../shared/constants/index.js';
import { useFetch } from '../hooks/useFetch.js';
import { thumbUrl } from '../util/format.js';
import ModalFrame from './ModalFrame.jsx';

// FR-43: original-size cover; falls back to the 512 px thumbnail when the library is offline.
export default function ModalCoverViewer({ albumId, coverHash, onClose }) {
  const { data } = useFetch(CH.COVER_ORIGINAL, { albumId }, [albumId]);
  const [failed, setFailed] = useState(false);
  const useOriginal = data?.available && !failed;
  const src = useOriginal ? data.url : thumbUrl(coverHash, THUMB_LARGE);
  return (
    <ModalFrame title="Cover" onClose={onClose} wide>
      {data && <img className="cover-viewer-img" src={src} alt="" onError={() => setFailed(true)} />}
      {data && !useOriginal && <div className="muted cover-viewer-note">Original image unavailable (library offline)</div>}
    </ModalFrame>
  );
}
