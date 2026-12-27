import { CheckCircle2, AlertCircle } from 'lucide-react';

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
      <div className="animate-sheet-up flex max-w-[380px] items-center gap-2 rounded-full bg-[#0F172A]/92 px-4 py-2.5 text-[13px] font-medium text-white shadow-lg backdrop-blur-md">
        {toast.kind === 'success' ? (
          <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
        ) : (
          <AlertCircle size={15} className="shrink-0 text-rose-400" />
        )}
        <span className="truncate">{toast.text}</span>
      </div>
    </div>
  );
}
