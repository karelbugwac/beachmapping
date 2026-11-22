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
    <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-neutral-900 ${className}`}>
      <div className="mb-4">
        <h2 className="text-base font-bold text-brand-navy-500 dark:text-brand-teal-300">{title}</h2>
        {helper && <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-neutral-400">{helper}</p>}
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
    <div className={`flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 px-5 py-8 text-center dark:border-neutral-700 ${className}`}>
      <div className="mb-3 text-slate-400 dark:text-neutral-500">{icon}</div>
      <p className="text-sm font-semibold text-slate-700 dark:text-neutral-200">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm leading-relaxed text-slate-600 dark:text-brand-sand-100">{description}</p>}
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
            className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 px-4 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal-400 ${
              active === tab.key
                ? 'border-brand-navy-500 text-brand-navy-700 dark:border-brand-teal-400 dark:text-brand-teal-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            {tab.label}
            {tab.badge && <span className="ml-2 rounded-full bg-brand-sun-100 px-2 py-0.5 text-[10px] text-brand-navy-700">{tab.badge}</span>}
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
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-6px_24px_rgba(15,23,42,.08)] backdrop-blur lg:left-[280px] dark:border-neutral-800 dark:bg-neutral-950/95">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
        {saved ? (
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            <Check className="h-4 w-4" /> All changes saved
          </p>
        ) : (
          <>
            <div className="min-w-0">
              {error ? (
                <p role="alert" className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" /> {error}
                </p>
              ) : (
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-neutral-200">
                  <span className="h-2 w-2 rounded-full bg-brand-sun-500" /> You have unsaved changes
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={onDiscard} className="min-h-11 px-3 text-sm font-bold text-slate-600 underline-offset-4 hover:underline dark:text-neutral-300">Discard</button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving || invalid}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-navy-500 px-5 text-sm font-bold text-white hover:bg-brand-navy-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
