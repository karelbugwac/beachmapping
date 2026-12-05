'use client';

import React, { useEffect, useState, useRef } from 'react';

export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ConfirmDialogState extends ConfirmDialogOptions {
  resolve: (value: boolean) => void;
}

/**
 * Triggers an in-app confirmation modal (replaces native window.confirm).
 * Returns a Promise that resolves to true if confirmed, false otherwise.
 */
export function confirmAction(
  optionsOrMessage: string | ConfirmDialogOptions
): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  const options: ConfirmDialogOptions =
    typeof optionsOrMessage === 'string'
      ? { message: optionsOrMessage }
      : optionsOrMessage;

  return new Promise((resolve) => {
    window.dispatchEvent(
      new CustomEvent('dagattabai:confirm', {
        detail: { ...options, resolve },
      })
    );
  });
}

export function ConfirmDialog() {
  const [dialog, setDialog] = useState<ConfirmDialogState | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const handleConfirm = (event: Event) => {
      const detail = (event as CustomEvent<ConfirmDialogState>).detail;
      setDialog(detail);
    };

    window.addEventListener('dagattabai:confirm', handleConfirm);
    return () => window.removeEventListener('dagattabai:confirm', handleConfirm);
  }, []);

  useEffect(() => {
    if (!dialog) return;

    // Auto-focus confirm button for keyboard accessibility
    const timer = setTimeout(() => confirmBtnRef.current?.focus(), 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dialog.resolve(false);
        setDialog(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dialog]);

  if (!dialog) return null;

  const handleCancel = () => {
    dialog.resolve(false);
    setDialog(null);
  };

  const handleConfirm = () => {
    dialog.resolve(true);
    setDialog(null);
  };

  const isDanger = dialog.danger !== false;

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-sm ui-modal p-5 shadow-2xl text-left">
        <h3
          id="confirm-dialog-title"
          className="ui-modal-title"
        >
          {dialog.title || 'Are you sure?'}
        </h3>
        <p className="mt-2 ui-modal-body">
          {dialog.message}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleCancel}
            className="btn-secondary"
          >
            {dialog.cancelLabel || 'Cancel'}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={handleConfirm}
            className={
              isDanger
                ? 'inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-5 py-2 text-[length:var(--font-button)] font-medium text-white transition-colors hover:bg-rose-800 cursor-pointer'
                : 'btn-primary'
            }
          >
            {dialog.confirmLabel || (isDanger ? 'Delete' : 'Confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

