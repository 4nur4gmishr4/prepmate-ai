import { useUIStore } from '../../store/uiStore';
import { Icon } from './Workbench';
export default function ToastContainer() {
  const { toasts, removeToast } = useUIStore();
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast" role={t.type === 'error' ? 'alert' : 'status'}>
          {t.message}
          <button
            className="icon-button"
            type="button"
            aria-label="Dismiss notification"
            onClick={() => removeToast(t.id)}
          >
            <Icon name="close" size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}
