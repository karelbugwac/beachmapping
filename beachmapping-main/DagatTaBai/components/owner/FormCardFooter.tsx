'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Save } from 'lucide-react';

export type FormSaveState = 'clean' | 'dirty' | 'saving' | 'error' | 'validation';

export function FormCardStatus({ state }: { state: FormSaveState }) {
  if (state === 'clean' || state === 'dirty') return null;

  const styles: Record<FormSaveState, string> = {
    clean: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200',
    dirty: 'bg-brand-sun-100 text-amber-900 dark:bg-brand-navy-800 dark:text-brand-sun-200',
    saving: 'bg-brand-navy-50 text-brand-navy-700 dark:bg-brand-navy-900/50 dark:text-brand-teal-200',
    error: 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200',
    validation: 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200',
  };
  const label: Record<FormSaveState, string> = {
    clean: 'Saved',
    dirty: 'Unsaved',
    saving: 'Saving',
    error: 'Not saved',
    validation: 'Not saved',
  };

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[length:var(--font-label)] font-semibold ${styles[state]}`}
    >
      {state === 'saving' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {(state === 'error' || state === 'validation') && <AlertCircle className="h-3.5 w-3.5" />}
      {label[state]}
    </span>
  );
}

export function FormCardFooter({
  dirty,
  saving,
  hasError = false,
  validationErrorCount = 0,
  changedFieldCount,
  sticky = false,
  appearance = 'default',
  confirmDiscard = true,
  onDiscard,
  onSave,
}: {
  dirty: boolean;
  saving: boolean;
  hasError?: boolean;
  validationErrorCount?: number;
  changedFieldCount: number;
  sticky?: boolean;
  appearance?: 'default' | 'basic' | 'settings';
  confirmDiscard?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const discardButtonRef = useRef<HTMLButtonElement>(null);
  const keepEditingButtonRef = useRef<HTMLButtonElement>(null);
  const state: FormSaveState = saving
    ? 'saving'
    : validationErrorCount > 0
      ? 'validation'
      : hasError
        ? 'error'
        : dirty
          ? 'dirty'
          : 'clean';
  const disabled = !dirty || saving;
  const basicAppearance = appearance === 'basic';
  const settingsAppearance = appearance === 'settings';
  const statusMessage = state === 'saving'
    ? (settingsAppearance ? 'Saving your changes...' : 'Saving your changes')
    : state === 'validation'
      ? `Please fix ${validationErrorCount} field${validationErrorCount === 1 ? '' : 's'} to save`
      : state === 'error'
        ? "Couldn't save. Please try again."
        : state === 'dirty'
          ? 'You have unsaved changes'
          : settingsAppearance
            ? 'All changes saved'
            : '';
  const showStatus = settingsAppearance || confirmingDiscard || state === 'saving' || state === 'error' || state === 'validation';

  useEffect(() => {
    if (confirmingDiscard) keepEditingButtonRef.current?.focus();
  }, [confirmingDiscard]);

  useEffect(() => {
    if (!confirmingDiscard) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmingDiscard(false);
        window.requestAnimationFrame(() => discardButtonRef.current?.focus());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmingDiscard]);

  useEffect(() => {
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      const dashboard = document.querySelector('[data-owner-dashboard]');
      if (!dashboard?.contains(document.activeElement)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!dirty || saving || confirmingDiscard) return;
      event.preventDefault();
      onSave();
    };
    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  }, [dirty, saving, confirmingDiscard, onSave]);

  const requestDiscard = () => {
    if (disabled) return;
    if (!confirmDiscard || changedFieldCount < 2) {
      onDiscard();
      return;
    }
    setConfirmingDiscard(true);
  };

  return (
    <div
      role="group"
      aria-label="Save changes"
      className={`flex flex-wrap items-center justify-between gap-3 ${settingsAppearance
          ? 'border-t border-slate-100 bg-white pt-3.5 dark:border-neutral-800 dark:bg-transparent'
          : basicAppearance
            ? 'rounded-2xl border border-[#E8E0CE] bg-white px-4 py-3 shadow-[0_6px_22px_rgba(18,64,103,0.12)] sm:px-5 dark:border-neutral-700 dark:bg-neutral-900'
            : `px-4 py-3 sm:px-5 ${sticky ? 'sticky bottom-3 z-20 rounded-2xl border border-brand-sand-200 shadow-[0_-8px_24px_rgba(18,65,104,0.12)]' : 'border-t'} ${state === 'validation'
              ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/60'
              : 'border-brand-sand-200 bg-brand-sand-50 dark:border-neutral-700 dark:bg-neutral-900'
            }`
        }`}
    >
      {showStatus && (
        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
          <p
            aria-live="polite"
            role={state === 'error' || state === 'validation' ? 'alert' : undefined}
            className={`flex items-center gap-2 text-[length:var(--font-body)] font-semibold ${state === 'clean' && !confirmingDiscard
                ? 'text-emerald-700 dark:text-emerald-300'
                : state === 'dirty' || confirmingDiscard
                  ? 'text-amber-800 dark:text-brand-sun-300'
                  : state === 'saving'
                    ? 'text-brand-navy-700 dark:text-brand-teal-200'
                    : 'text-red-700 dark:text-red-300'
              }`}
          >
            {!confirmingDiscard && state === 'clean' && <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />}
            {!confirmingDiscard && state === 'dirty' && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-amber-600 dark:bg-brand-sun-400" />}
            {!confirmingDiscard && state === 'saving' && <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" />}
            {(confirmingDiscard || state === 'error' || state === 'validation') && <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />}
            {confirmingDiscard ? 'Discard all changes?' : statusMessage}
          </p>
        </div>
      )}
      <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
        {confirmingDiscard ? (
          <>
            <button
              ref={keepEditingButtonRef}
              type="button"
              onClick={() => {
                setConfirmingDiscard(false);
                window.requestAnimationFrame(() => discardButtonRef.current?.focus());
              }}
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[length:var(--font-body)] font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 sm:flex-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-brand-teal-200 dark:hover:bg-neutral-800 cursor-pointer"
            >
              Keep editing
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingDiscard(false);
                onDiscard();
              }}
              className="min-h-11 flex-1 rounded-xl bg-red-700 px-4 py-2.5 text-[length:var(--font-body)] font-semibold text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 sm:flex-none cursor-pointer"
            >
              Discard
            </button>
          </>
        ) : (
          <>
            <button
              ref={discardButtonRef}
              type="button"
              onClick={requestDiscard}
              disabled={disabled}
              aria-disabled={disabled}
              className={`min-h-11 flex-1 rounded-xl border px-4 py-2.5 text-[length:var(--font-body)] font-semibold focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none cursor-pointer ${settingsAppearance
                  ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:bg-neutral-800'
                  : 'border-brand-navy-500 bg-white text-brand-navy-700 hover:bg-brand-navy-50 focus-visible:ring-2 focus-visible:ring-brand-sun-500 dark:bg-neutral-950 dark:text-brand-teal-200 dark:hover:bg-neutral-800'
                }`}
            >
              Discard
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={disabled}
              aria-disabled={disabled}
              title="Save changes (Ctrl+S)"
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-[length:var(--font-body)] font-bold focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none cursor-pointer ${settingsAppearance
                  ? 'bg-brand-navy-500 text-white hover:bg-brand-navy-600 focus-visible:ring-2 focus-visible:ring-brand-teal-400'
                  : basicAppearance
                    ? 'bg-[#124067] text-white hover:bg-[#0F375A] focus-visible:ring-2 focus-visible:ring-brand-sun-500'
                    : 'bg-brand-navy-500 text-white hover:bg-brand-navy-600 focus-visible:ring-2 focus-visible:ring-brand-sun-500'
                }`}
            >
              {saving ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Save aria-hidden="true" className="h-4 w-4" />}
              {saving ? 'Saving...' : settingsAppearance ? 'Save changes' : 'Save Changes'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
