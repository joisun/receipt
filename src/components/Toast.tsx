import { AlertCircle, Check } from 'lucide-react';

export const TOAST_DURATION_MS = 3200;

export interface ToastState {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

interface ToastProps {
  toast: ToastState | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4"
    >
      <div
        key={toast.id}
        style={{ animationDuration: `${TOAST_DURATION_MS}ms` }}
        className="toast-message flex max-w-[380px] items-center gap-2 rounded-full bg-zinc-900 px-4 py-2 text-[13px] font-medium text-white shadow-md"
      >
        {toast.kind === 'success' ? (
          <Check size={14} strokeWidth={2.5} className="shrink-0 text-emerald-400" />
        ) : (
          <AlertCircle size={14} className="shrink-0 text-red-400" />
        )}
        <span className="truncate">{toast.text}</span>
      </div>
    </div>
  );
}
