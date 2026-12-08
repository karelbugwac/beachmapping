'use client';

import React from 'react';
import { AlertCircle, Check, Loader2 } from 'lucide-react';

export function SectionCard({
  title,
  helper,
  children,
  className = '',
}: {
  title: string;
  helper?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`ui-card p-5 shadow-2xs ${className}`}>
      <div className="mb-4">
        <h2 className="ui-card-title">{title}</h2>
        {helper && <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">{helper}</p>}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] px-5 py-8 text-center ${className}`}>
      <div className="mb-3 text-[var(--color-text-secondary)]">{icon}</div>
      <p className="ui-card-title">{title}</p>
      {description && <p className="mt-1 max-w-md ui-card-body">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function TabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ key: string; label: string; badge?: string }>;
  active: string;
  onChange: (key: string) => void;
}) {
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  React.useEffect(() => {
    document.getElementById(`owner-tab-${active}`)?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [active]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    onChange(tabs[next].key);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="relative min-w-0 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
      <div
        role="tablist"
        aria-label="Manage information sections"
        className="flex min-w-0 snap-x snap-mandatory items-center gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[1024px]:w-full min-[1024px]:gap-0"
      >
        {tabs.map((tab, index) => {
          const isActive = active === tab.key;
          return (
            <button
              key={tab.key}
              ref={(element) => { tabRefs.current[index] = element; }}
              type="button"
              role="tab"
              id={`owner-tab-${tab.key}`}
              aria-selected={isActive}
              aria-current={isActive ? 'page' : undefined}
              aria-controls={`owner-panel-${tab.key}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.key)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={`relative inline-flex min-h-11 flex-none snap-start items-center justify-center gap-2 whitespace-nowrap border-b-2 px-1 py-2.5 text-[length:var(--font-button)] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] focus-visible:rounded-md min-[1024px]:min-w-0 min-[1024px]:flex-1 ${
                isActive
                  ? 'border-[var(--field-focus)] text-[var(--color-title)]'
                  : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-[var(--btn-primary-bg)] px-2 text-[length:var(--font-label)] font-bold text-[var(--btn-primary-text)]">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function StickySaveBar({
  visible,
  saving,
  saved,
  error,
  invalid,
  onDiscard,
  onSave,
}: {
  visible: boolean;
  saving: boolean;
  saved: boolean;
  error?: string;
  invalid?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}) {
  if (!visible && !saved) return null;
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--navbar-border)] bg-[var(--navbar-bg)] px-4 py-3 shadow-[0_-6px_24px_rgba(15,23,42,.08)] lg:left-[260px]">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        {saved ? (
          <p role="status" className="ui-feedback-success rounded-lg px-3 py-1.5 flex items-center gap-2">
            <Check className="h-4 w-4" aria-hidden="true" /> All changes saved
          </p>
        ) : (
          <>
            <div className="min-w-0">
              {error ? (
                <p role="alert" className="ui-feedback-error rounded-lg px-3 py-1.5 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
                </p>
              ) : (
                <p className="flex items-center gap-2 ui-feedback text-[var(--color-title)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--color-gold)]" /> You have unsaved changes
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={onDiscard} className="btn-secondary">Discard</button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving || invalid}
                className="btn-primary"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function FloatingSaveBar({
  dirty,
  saving,
  error,
  validationErrorCount = 0,
  changedFieldCount = 0,
  onDiscard,
  onSave,
}: {
  dirty: boolean;
  saving: boolean;
  error?: string;
  validationErrorCount?: number;
  changedFieldCount?: number;
  onDiscard: () => void;
  onSave: () => void;
}) {
  const [confirmingDiscard, setConfirmingDiscard] = React.useState(false);
  const discardButtonRef = React.useRef<HTMLButtonElement>(null);
  const keepEditingButtonRef = React.useRef<HTMLButtonElement>(null);

  const showConfirmDiscard = confirmingDiscard && dirty && !saving;

  React.useEffect(() => {
    if (!showConfirmDiscard) return;
    keepEditingButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmingDiscard(false);
        window.requestAnimationFrame(() => discardButtonRef.current?.focus());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showConfirmDiscard]);

  React.useEffect(() => {
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
      const dashboard = document.querySelector('[data-owner-dashboard]');
      if (!dashboard?.contains(document.activeElement)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!dirty || saving || showConfirmDiscard) return;
      event.preventDefault();
      onSave();
    };
    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  }, [dirty, saving, showConfirmDiscard, onSave]);

  const handleDiscardClick = () => {
    if (!dirty || saving) return;
    if (changedFieldCount >= 2) {
      setConfirmingDiscard(true);
      return;
    }
    onDiscard();
  };

  const statusText = saving
    ? 'Saving...'
    : showConfirmDiscard
      ? 'Discard your changes?'
      : validationErrorCount > 0
        ? `Fix ${validationErrorCount} highlighted field${validationErrorCount === 1 ? '' : 's'}`
        : error
          ? "Couldn't save. Please try again."
          : 'You have unsaved changes';

  return (
    <div
      aria-hidden={!dirty}
      inert={!dirty}
      className={`owner-save-bar fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[var(--shadow-soft)] transition-[opacity,transform] duration-200 motion-reduce:transition-none lg:left-[var(--owner-sidebar-w)] ${
        dirty ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0'
      }`}
    >
      <div
        role="group"
        aria-label="Save listing changes"
        className="mx-auto flex w-full max-w-6xl flex-col gap-2.5 md:flex-row md:items-center md:justify-between"
      >
        <p
          role={error || validationErrorCount > 0 ? 'alert' : 'status'}
          aria-live="polite"
          className={`min-w-0 text-[length:var(--font-body)] font-medium ${error || validationErrorCount > 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-text)]'}`}
        >
          {statusText}
        </p>

        <div className="grid w-full shrink-0 grid-cols-2 gap-2 md:flex md:w-auto">
          {showConfirmDiscard ? (
            <>
              <button
                ref={keepEditingButtonRef}
                type="button"
                onClick={() => {
                  setConfirmingDiscard(false);
                  window.requestAnimationFrame(() => discardButtonRef.current?.focus());
                }}
                className="btn-secondary min-h-11 w-full !normal-case !tracking-normal !px-4 !py-2.5 text-[length:var(--font-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] md:w-auto"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingDiscard(false);
                  onDiscard();
                }}
                className="btn-secondary min-h-11 w-full !normal-case !tracking-normal !px-4 !py-2.5 text-[length:var(--font-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] md:w-auto"
              >
                Discard
              </button>
            </>
          ) : (
            <>
              <button
                ref={discardButtonRef}
                type="button"
                onClick={handleDiscardClick}
                disabled={!dirty || saving}
                className="btn-secondary min-h-11 w-full !normal-case !tracking-normal !px-4 !py-2.5 text-[length:var(--font-button)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={!dirty || saving}
                className="btn-primary inline-flex min-h-11 w-full items-center justify-center gap-1.5 !normal-case !tracking-normal !px-4 !py-2.5 text-[length:var(--font-button)] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:cursor-not-allowed disabled:opacity-50 md:w-auto"
              >
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
