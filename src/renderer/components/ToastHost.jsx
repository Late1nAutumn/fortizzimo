import './ToastHost.css';
import { useUiStore } from '../stores/uiStore.js';
import Toast from './Toast.jsx';

export default function ToastHost() {
  const toasts = useUiStore((s) => s.toasts);
  const dismiss = useUiStore((s) => s.dismissToast);
  return (
    <div className="toast-host">
      {toasts.map((t) => (
        <Toast key={t.id} level={t.level} message={t.message} onClose={() => dismiss(t.id)} />
      ))}
    </div>
  );
}
