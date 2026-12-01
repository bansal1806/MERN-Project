import { useEffect } from 'react';
import { CheckCircle, X } from 'lucide-react';

const VISIBLE_MS = 6000;

function Toast({ toast, onDismiss }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-success-200 bg-success-50 py-2 pr-2 pl-4 text-sm font-semibold text-success-700 shadow-lift">
      <CheckCircle size={18} />
      <span className="flex-1">{toast.text}</span>
      <button
        type="button"
        aria-label="Dismiss message"
        className="flex size-11 items-center justify-center rounded-lg"
        onClick={() => onDismiss(toast.id)}
      >
        <X size={16} />
      </button>
    </div>
  );
}

export default function Toasts({ toasts, onDismiss }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-20 lg:bottom-4 z-100 flex flex-col gap-2 sm:left-auto sm:w-96"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
