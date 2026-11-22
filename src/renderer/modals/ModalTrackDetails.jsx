import './ModalTrackDetails.css';
import { CH } from '../../shared/channels.js';
import { MODAL } from '../../shared/constants/index.js';
import { useFetch } from '../hooks/useFetch.js';
import { useUiStore } from '../stores/uiStore.js';
import { formatDuration } from '../util/format.js';
import ModalFrame from './ModalFrame.jsx';
import DetailRow from '../components/DetailRow.jsx';

// FR-40: file path, format and audio properties; CUE origin for virtual tracks.
export default function ModalTrackDetails({ trackId, onClose }) {
  const openModal = useUiStore((s) => s.openModal);
  const { data: d, error } = useFetch(CH.TRACK_DETAILS, { trackId }, [trackId]);
  return (
    <ModalFrame title="Track Details" onClose={onClose} wide>
      {error && <div className="modal-error">{error.message}</div>}
      {d && (
        <div className="track-details">
          <DetailRow label="Title" value={d.title} />
          <DetailRow label="Artist" value={d.artist} />
          <DetailRow label="Album" value={d.album} />
          <DetailRow label="Album artist" value={d.albumArtist} />
          <DetailRow label="Track / Disc" value={`${d.trackNo ?? '-'} / ${d.discNo ?? '-'}`} />
          <DetailRow label="Year / Genre" value={[d.year, d.genre].filter(Boolean).join(' / ')} />
          <DetailRow label="Duration" value={formatDuration(d.durationSec)} />
          <DetailRow label="File" value={d.absPath} />
          <DetailRow label="Format" value={[d.format?.toUpperCase(), d.codec, d.container].filter(Boolean).join(' / ')} />
          <DetailRow
            label="Audio"
            value={[
              d.sampleRate ? `${d.sampleRate} Hz` : null,
              d.bitDepth ? `${d.bitDepth} bit` : null,
              d.channels ? `${d.channels} ch` : null,
              d.bitrate ? `${Math.round(d.bitrate / 1000)} kbps` : null,
            ]
              .filter(Boolean)
              .join(', ')}
          />
          {d.cue && (
            <>
              <DetailRow label="CUE sheet" value={d.cue.cuePath} />
              <DetailRow label="CUE range" value={`${formatDuration(d.cue.startSec)} - ${d.cue.endSec != null ? formatDuration(d.cue.endSec) : 'end of file'}`} />
              <DetailRow label="CUE encoding" value={d.cue.encodingUsed || 'n/a'} />
              {d.cue.cueRelPath && (
                <button
                  className="btn track-details-action"
                  onClick={() => openModal(MODAL.CUE_ENCODING, { libraryId: d.cue.libraryId, cueRelPath: d.cue.cueRelPath })}
                >
                  Change CUE Encoding
                </button>
              )}
            </>
          )}
        </div>
      )}
    </ModalFrame>
  );
}
