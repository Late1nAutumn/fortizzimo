import clsx from 'clsx';
import './Toast.css';
import IconClose from '../icons/IconClose.jsx';

export default function Toast({ level, message, onClose }) {
  return (
    <div className={clsx('toast', `toast--${level}`)}>
      <span className="toast-message">{message}</span>
      <button className="toast-close" onClick={onClose} title="Dismiss">
        <IconClose size={12} />
      </button>
    </div>
  );
}
