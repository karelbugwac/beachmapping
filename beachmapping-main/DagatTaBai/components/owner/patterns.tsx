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
    tabRefs.current[tabs.findIndex((tab) => tab.key === active)]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    });
  }, [active, tabs]);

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
    <div className="relative -mx-3.5 sm:mx-0">
      <div role="tablist" aria-label="Manage information sections" className="flex overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((tab, index) => (
          <button
            key={tab.key}
            ref={(element) => { tabRefs.current[index] = element; }}
            type="button"
            role="tab"
            id={`owner-tab-${tab.key}`}
            aria-selected={active === tab.key}
            aria-controls={`owner-panel-${tab.key}`}
            tabIndex={active === tab.key ? 0 : -1}
            onClick={() => onChange(tab.key)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 px-4 text-[length:var(--font-button)] font-medium transition-colors ${
              active === tab.key
                ? 'border-[var(--field-focus)] text-[var(--color-title)] font-semibold'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
            }`}
          >
            {tab.label}
            {tab.badge && (
              <span className="ml-2 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5 text-[length:var(--font-feedback)] text-[var(--color-title)]">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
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
