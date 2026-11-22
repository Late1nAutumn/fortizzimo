import { useState } from 'react';
import clsx from 'clsx';
import ModalFrame from './ModalFrame.jsx';

export default function ModalConfirm({ title, message, confirmLabel = 'OK', danger = false, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <ModalFrame
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className={clsx('btn', danger ? 'btn--danger' : 'btn--primary')} disabled={busy} onClick={confirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p>{message}</p>
      {error && <div className="modal-error">{error}</div>}
    </ModalFrame>
  );
}
