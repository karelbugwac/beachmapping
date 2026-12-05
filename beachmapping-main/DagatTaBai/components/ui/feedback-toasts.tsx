'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Trash2, X } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'destructive';
type ToastItem = { id: number; kind: ToastKind; message: string; mobileMessage: string };
type ToastEventDetail = { kind: ToastKind; message: string };

export function showToast(message: string, kind: ToastKind = 'success') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ToastEventDetail>('dagattabai:toast', {
      detail: { kind, message },
    })
  );
}

export function clearToasts() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem('dtb:pending-toast');
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('dagattabai:toast-clear'));
}

function canonicalToastMessage(raw: string, kind: ToastKind): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return kind === 'error' ? 'An error occurred.' : 'Done!';
  }

  // Preserve specific user/backend error messages without wiping them out
  if (kind === 'error') {
    if (/^500|502|503/i.test(trimmed)) return 'Server unavailable.';
    return trimmed;
  }

  return trimmed;
}

export function compactMobileError(message: string): string {
  return message
    .replace(/with this email address/gi, 'with this email')
    .replace(/before temporary lockout\./gi, '')
    .replace(/before temporary lockout/gi, '')
    .replace(/Please register first\./gi, '')
    .replace(/Please register first/gi, '')
    .replace(/Please try again\./gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function FeedbackToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    let nextId = 0;
    const timers = new Map<number, ReturnType<typeof setTimeout>>();

    const handleToast = (event: Event) => {
      const { kind, message } = (event as CustomEvent<ToastEventDetail>).detail;
      const normalizedMessage = canonicalToastMessage(message, kind);
      const id = ++nextId;

      setToasts((current) => [
        ...current,
        {
          id,
          kind,
          message: normalizedMessage,
          mobileMessage: kind === 'error' ? compactMobileError(normalizedMessage) : normalizedMessage,
        },
      ]);

      // Auto-dismiss after exactly 3 seconds
      timers.set(
        id,
        setTimeout(() => {
          setToasts((current) => current.filter((toast) => toast.id !== id));
          timers.delete(id);
        }, 3000)
      );
    };

    const handleClear = () => {
      timers.forEach(clearTimeout);
      timers.clear();
      setToasts([]);
    };

    window.addEventListener('dagattabai:toast', handleToast);
    window.addEventListener('dagattabai:toast-clear', handleClear);
    try {
      const pendingMessage = window.sessionStorage.getItem('dtb:pending-toast');
      if (pendingMessage) {
        window.sessionStorage.removeItem('dtb:pending-toast');
        handleToast(
          new CustomEvent<ToastEventDetail>('dagattabai:toast', {
            detail: { kind: 'success', message: pendingMessage },
          })
        );
      }
    } catch {
      // Session storage can be unavailable in restricted browser contexts.
    }
    return () => {
      window.removeEventListener('dagattabai:toast', handleToast);
      window.removeEventListener('dagattabai:toast-clear', handleClear);
      timers.forEach(clearTimeout);
    };
  }, []);

  const dismiss = (id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  };

  return (
    <div
      className="fixed left-1/2 top-5 z-[9999] flex w-[min(94vw,420px)] -translate-x-1/2 flex-col items-center gap-2.5 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isError = toast.kind === 'error';
        const isSuccess = toast.kind === 'success';
        const isDestructive = toast.kind === 'destructive';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto flex w-full items-center justify-between gap-3 rounded-none p-3 sm:py-3.5 sm:px-4 shadow-xl animate-in fade-in slide-in-from-top-3 duration-200 transition-all ${
              isError
                ? 'bg-[#D32F2F] border border-red-700/60 text-white shadow-red-950/30'
                : isSuccess
                ? 'bg-emerald-600 border border-emerald-700/60 text-white shadow-emerald-950/25'
                : 'bg-rose-600 border border-rose-700/60 text-white shadow-rose-950/25'
            }`}
          >
            {/* Left Badge: White square box with symbol matching reference */}
            <div className="w-5 h-5 rounded-none bg-white flex items-center justify-center shrink-0 shadow-xs select-none">
              {isError ? (
                <span className="font-black text-xs leading-none text-[#D32F2F]">!</span>
              ) : isSuccess ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 stroke-[2.5]" />
              ) : (
                <Trash2 className="w-3.5 h-3.5 text-rose-600 stroke-[2.5]" />
              )}
            </div>

            {/* Message Text: White, clean, not bold, center-aligned */}
            <div className="flex-1 text-center text-[length:var(--font-feedback)] font-normal leading-relaxed text-white break-words">
              <span className="sm:hidden">{toast.mobileMessage}</span>
              <span className="hidden sm:inline">{toast.message}</span>
            </div>

            {/* Dismiss Button: White X */}
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="text-white/80 hover:text-white p-0.5 rounded-none shrink-0 transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
