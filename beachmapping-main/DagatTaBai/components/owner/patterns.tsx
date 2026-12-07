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
    <div className="relative border-b border-[#E8E2D8]">
      <div
        role="tablist"
        aria-label="Manage information sections"
        className="flex items-center gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-0.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3A63] focus-visible:rounded-md ${
                isActive
                  ? 'border-[#0F3A63] text-[#0F3A63]'
                  : 'border-transparent text-[#6B6558] hover:text-[#0F3A63]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F5B84A] px-2 text-[11px] font-bold text-[#3B2A00]">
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
  saved = false,
  error,
  validationErrorCount = 0,
  changedFieldCount = 0,
  onDiscard,
  onSave,
}: {
  dirty: boolean;
  saving: boolean;
  saved?: boolean;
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
    : saved && !dirty
      ? 'Changes saved'
      : showConfirmDiscard
        ? 'Discard your changes?'
        : validationErrorCount > 0
          ? `Fix ${validationErrorCount} highlighted field${validationErrorCount === 1 ? '' : 's'}`
          : error
            ? "Couldn't save. Please try again."
            : dirty
              ? 'You have unsaved changes'
              : '';
  const hasStatus = Boolean(statusText);

  return (
    <div className="pt-4 flex justify-end">
      <div
        role="group"
        aria-label="Save listing changes"
        className={`flex w-full sm:w-auto max-w-[560px] flex-wrap items-center ${
          hasStatus ? 'justify-between' : 'justify-end'
        } gap-2 rounded-full bg-[#0F3A63] px-3.5 py-2 text-white shadow-[0_12px_32px_rgba(15,58,99,0.22)] transition-colors duration-200 sm:flex-nowrap sm:gap-4 sm:px-5 sm:py-2.5`}
      >
        {hasStatus && (
          <div className="flex min-w-0 items-center gap-2.5 pl-1">
            {saving ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none text-[#F5B84A]" />
            ) : saved && !dirty ? (
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E4F5EC] text-[#14653F]"
              >
                <Check className="h-3.5 w-3.5" />
              </span>
            ) : dirty && !error && validationErrorCount === 0 && !showConfirmDiscard ? (
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#F5B84A]" />
            ) : (
              <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-[#F5B84A]" />
            )}
            <p
              role={error || validationErrorCount > 0 ? 'alert' : 'status'}
              aria-live="polite"
              className="truncate text-xs font-medium text-white sm:text-sm"
            >
              {statusText}
            </p>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-2">
          {showConfirmDiscard ? (
            <>
              <button
                ref={keepEditingButtonRef}
                type="button"
                onClick={() => {
                  setConfirmingDiscard(false);
                  window.requestAnimationFrame(() => discardButtonRef.current?.focus());
                }}
                className="min-h-[44px] rounded-full border-[1.5px] border-[#6F8DB0] bg-transparent px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#F5B84A] focus-visible:outline-offset-2 sm:px-4 sm:text-sm cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingDiscard(false);
                  onDiscard();
                }}
                className="min-h-[44px] rounded-full bg-[#F5B84A] px-4 text-xs font-bold text-[#3B2A00] transition-colors hover:bg-[#F5B84A]/90 focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 sm:px-5 sm:text-sm cursor-pointer"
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
                className="min-h-[44px] rounded-full border-[1.5px] border-[#6F8DB0] bg-transparent px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#F5B84A] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:border-[#6F8DB0]/55 disabled:text-[#FAF5EE]/70 disabled:hover:bg-transparent sm:px-4 sm:text-sm cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={!dirty || saving}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#F5B84A] px-4 text-xs font-bold text-[#3B2A00] transition-colors hover:bg-[#F5B84A]/90 focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:bg-[#F5B84A]/75 disabled:text-[#3B2A00]/85 disabled:hover:bg-[#F5B84A]/75 sm:px-5 sm:text-sm cursor-pointer"
              >
                {saving && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
