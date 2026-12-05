import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
}

interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
}

interface ToastContextValue {
  showToast: (message: string, kind?: ToastKind) => void;
  confirmAction: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const showToast = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const confirmAction = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const closeConfirm = (accepted: boolean) => {
    if (confirmState) {
      confirmState.resolve(accepted);
      setConfirmState(null);
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, confirmAction }}>
      {children}

      {/* Accessible Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-16 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-sm ${
              t.kind === 'error'
                ? 'bg-mc-light-blush border-mc-accent text-mc-primary'
                : t.kind === 'success'
                  ? 'bg-mc-light-blue border-mc-soft-blue text-mc-primary'
                  : 'bg-white border-mc-border text-mc-primary'
            }`}
          >
            {t.kind === 'error' ? (
              <AlertCircle className="w-5 h-5 text-mc-accent shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className={`w-5 h-5 shrink-0 mt-0.5 ${t.kind === 'success' ? 'text-mc-soft-blue' : 'text-mc-primary'}`} />
            )}
            <p className="text-sm font-medium flex-1 leading-snug">{t.message}</p>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="min-h-[44px] min-w-[44px] -my-1.5 -mr-1.5 flex items-center justify-center rounded-lg hover:bg-white/60 shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirmation Dialog */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          className="fixed inset-0 z-50 bg-mc-primary/40 flex items-end sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-white border border-mc-border rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <h2 id="confirm-dialog-title" className="font-display text-xl font-semibold text-mc-primary">
                {confirmState.options.title}
              </h2>
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                aria-label="Close dialog"
                className="min-h-[44px] min-w-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-mc-muted hover:bg-mc-light-blue shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-2 text-[15px] sm:text-sm text-mc-muted leading-relaxed">
              {confirmState.options.description}
            </p>
            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button
                type="button"
                onClick={() => closeConfirm(false)}
                className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl border border-mc-border text-mc-primary font-medium text-sm hover:bg-mc-light-blue"
              >
                Keep as is
              </button>
              <button
                type="button"
                onClick={() => closeConfirm(true)}
                className={`w-full sm:w-auto min-h-[48px] px-5 rounded-xl font-semibold text-sm transition-colors ${
                  confirmState.options.destructive
                    ? 'bg-mc-accent hover:bg-mc-primary text-mc-primary hover:text-white'
                    : 'bg-mc-primary hover:bg-mc-soft-blue text-white'
                }`}
              >
                {confirmState.options.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
