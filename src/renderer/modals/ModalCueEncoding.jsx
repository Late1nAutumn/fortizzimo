import { useEffect, useState } from 'react';
import './ModalCueEncoding.css';
import { CH } from '../../shared/channels.js';
import { USER_SELECTABLE_ENCODINGS } from '../../shared/constants/index.js';
import { invoke } from '../api/fz.js';
import { useScanStore } from '../stores/scanStore.js';
import { useUiStore } from '../stores/uiStore.js';
import ModalFrame from './ModalFrame.jsx';

const ENCODING_LABEL = Object.freeze({
  utf8: 'UTF-8',
  utf16le: 'UTF-16 LE',
  shift_jis: 'Shift-JIS (Japanese)',
  gb18030: 'GBK / GB18030 (Simplified Chinese)',
  big5: 'Big5 (Traditional Chinese)',
  'euc-jp': 'EUC-JP (Japanese)',
  'euc-kr': 'EUC-KR (Korean)',
  'windows-1252': 'Windows-1252 (Western)',
});

// FR-24: preview a CUE with another encoding and remember the choice.
export default function ModalCueEncoding({ libraryId, cueRelPath, onClose }) {
  const toast = useUiStore((s) => s.toast);
  const [encoding, setEncoding] = useState(USER_SELECTABLE_ENCODINGS[0]);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke(CH.CUE_PREVIEW, { libraryId, cueRelPath, encoding })
      .then((p) => {
        setPreview(p);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, [libraryId, cueRelPath, encoding]);

  async function apply(enc) {
    try {
      useScanStore.setState({ running: true });
      await invoke(CH.CUE_SET_ENCODING, { libraryId, cueRelPath, encoding: enc });
      onClose();
    } catch (e) {
      useScanStore.setState({ running: false });
      toast('error', e.message);
    }
  }

  return (
    <ModalFrame
      title="CUE Encoding"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={() => apply(null)} title="Go back to automatic detection">
            Use Automatic
          </button>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn--primary" onClick={() => apply(encoding)}>
            Use This Encoding
          </button>
        </>
      }
    >
      <div className="cue-encoding-file muted">{cueRelPath}</div>
      <div className="modal-field">
        <span>Encoding</span>
        <select value={encoding} onChange={(e) => setEncoding(e.target.value)}>
          {USER_SELECTABLE_ENCODINGS.map((e) => (
            <option key={e} value={e}>
              {ENCODING_LABEL[e] || e}
            </option>
          ))}
        </select>
      </div>
      {error && <div className="modal-error">{error}</div>}
      {preview && (
        <>
          <div className="cue-encoding-titles">
            {preview.trackTitles.map((t, i) => (
              <div key={`${i}-${t}`}>
                {String(i + 1).padStart(2, '0')}. {t}
              </div>
            ))}
          </div>
          <pre className="cue-encoding-text">{preview.text}</pre>
        </>
      )}
    </ModalFrame>
  );
}
