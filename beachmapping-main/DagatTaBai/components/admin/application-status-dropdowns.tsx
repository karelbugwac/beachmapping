'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_BADGE_CLASSES,
  APPLICATION_STATUS_DESCRIPTIONS,
  APPLICATION_STATUS_DOT_CLASSES,
  APPLICATION_STATUS_LABELS,
  type ApplicationStatus,
} from '@/lib/constants/application-status';

type StatusFilterValue = 'all' | ApplicationStatus;

function useDismissable(open: boolean, close: () => void) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        close();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, close]);

  return containerRef;
}

export function StatusFilterDropdown({
  value,
  counts,
  onChange,
}: {
  value: StatusFilterValue;
  counts: Record<StatusFilterValue, number>;
  onChange: (value: StatusFilterValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const containerRef = useDismissable(open, close);
  const listRef = useRef<HTMLDivElement>(null);

  const options: Array<{ value: StatusFilterValue; label: string; dotClass: string | null }> = [
    { value: 'all', label: 'All statuses', dotClass: null },
    ...APPLICATION_STATUSES.map((status) => ({
      value: status as StatusFilterValue,
      label: APPLICATION_STATUS_LABELS[status],
      dotClass: APPLICATION_STATUS_DOT_CLASSES[status],
    })),
  ];

  const selectedLabel = value === 'all' ? 'All' : APPLICATION_STATUS_LABELS[value];

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!open) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index - 1 + items.length) % items.length;
      items[next]?.focus();
    }
  };

  return (
    <div ref={containerRef} className="relative w-full md:w-auto" onKeyDown={handleKeyDown}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="ui-field flex min-h-10 w-full items-center justify-between gap-2 !rounded-full px-3.5 text-left text-[length:var(--font-body)] md:w-52"
      >
        <span className="truncate">Status: {selectedLabel}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--color-text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label="Filter by status"
          className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-soft)] md:left-auto md:right-0 md:w-64"
        >
          {options.map((option) => {
            const selected = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(option.value);
                  close();
                }}
                className={`flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left text-[length:var(--font-body)] transition-colors hover:bg-[var(--color-bg)] focus-visible:bg-[var(--color-bg)] focus-visible:outline-none ${
                  selected ? 'font-medium text-[var(--color-title)]' : 'text-[var(--color-text)]'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${option.dotClass ?? 'border border-[var(--color-border)] bg-[var(--color-surface)]'}`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <span className="shrink-0 tabular-nums text-[var(--color-text-secondary)]">({counts[option.value]})</span>
                {selected && <Check className="h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CategoryFilterDropdown({
  value,
  label = 'Category',
  options,
  onChange,
  className = '',
}: {
  value: string;
  label?: string;
  options: Array<{ value: string; label: string; count: number; dotClass?: string }>;
  onChange: (value: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const containerRef = useDismissable(open, close);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!open) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index - 1 + items.length) % items.length;
      items[next]?.focus();
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full sm:w-auto ${className}`} onKeyDown={handleKeyDown}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="ui-field flex min-h-11 w-full items-center justify-between gap-2 !rounded-full px-4 text-left text-[length:var(--font-body)] sm:w-52"
      >
        <span className="truncate">{label}: {selectedLabel}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--color-text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label={`Filter by ${label.toLowerCase()}`}
          className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-soft)] sm:left-auto sm:right-0 sm:w-64"
        >
          {options.map((option) => {
            const selected = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(option.value);
                  close();
                }}
                className={`flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left text-[length:var(--font-body)] transition-colors hover:bg-[var(--color-bg)] focus-visible:bg-[var(--color-bg)] focus-visible:outline-none ${
                  selected ? 'font-medium text-[var(--color-title)]' : 'text-[var(--color-text)]'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${option.dotClass ?? 'border border-[var(--color-border)] bg-[var(--color-surface)]'}`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <span className="shrink-0 tabular-nums text-[var(--color-text-secondary)]">({option.count})</span>
                {selected && <Check className="h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StatusBadgeDropdown({
  status,
  busy = false,
  disabled = false,
  onSelect,
  compact = false,
}: {
  status: ApplicationStatus;
  busy?: boolean;
  disabled?: boolean;
  onSelect: (status: ApplicationStatus) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [desktopPanel, setDesktopPanel] = useState(false);
  const [panelPos, setPanelPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const close = () => setOpen(false);
  const containerRef = useDismissable(open, close);
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !desktopPanel) return;
    const dismiss = () => setOpen(false);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [open, desktopPanel]);

  const toggle = () => {
    if (open) {
      setPanelPos(null);
      setOpen(false);
      return;
    }
    const isDesktop = window.matchMedia('(min-width: 768px)').matches;
    setDesktopPanel(isDesktop);
    if (isDesktop && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const estimatedHeight = 380;
      const openUp = rect.bottom + estimatedHeight > window.innerHeight && rect.top > estimatedHeight;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - 296));
      setPanelPos(
        openUp
          ? { bottom: window.innerHeight - rect.top + 4, left }
          : { top: rect.bottom + 4, left }
      );
    }
    setOpen(true);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!open) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index - 1 + items.length) % items.length;
      items[next]?.focus();
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block" onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Change status, currently ${APPLICATION_STATUS_LABELS[status]}`}
        disabled={disabled}
        onClick={toggle}
        className={`inline-flex items-center gap-1.5 rounded-full border font-medium transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:cursor-not-allowed disabled:opacity-60 ${
          compact ? 'px-2 py-1 text-[length:var(--font-feedback)]' : 'px-2.5 py-1 text-[length:var(--font-button)]'
        } ${APPLICATION_STATUS_BADGE_CLASSES[status]}`}
      >
        {busy ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        ) : (
          <span className={`h-1.5 w-1.5 rounded-full ${APPLICATION_STATUS_DOT_CLASSES[status]}`} aria-hidden="true" />
        )}
        <span>{APPLICATION_STATUS_LABELS[status]}</span>
        <ChevronDown className="h-3 w-3 opacity-70" aria-hidden="true" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-[65] bg-[var(--color-title)]/40 md:hidden" aria-hidden="true" />
          <div
            ref={listRef}
            role="listbox"
            aria-label="Change application status"
            className={`fixed z-[70] w-72 max-h-[75vh] overflow-y-auto border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-soft)] ${
              desktopPanel
                ? 'rounded-[var(--radius-md)]'
                : 'inset-x-0 bottom-0 z-[66] rounded-t-2xl'
            }`}
            style={
              desktopPanel && panelPos
                ? {
                    top: panelPos.top,
                    bottom: panelPos.bottom,
                    left: panelPos.left,
                  }
                : undefined
            }
          >
            <div className="border-b border-[var(--color-border)] px-4 pb-2 pt-3 md:hidden" aria-hidden="true">
              <div className="mx-auto h-1 w-10 rounded-full bg-[var(--color-border)]" />
            </div>
            <p className="px-4 pb-1 pt-2 text-[length:var(--font-feedback)] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)] md:hidden">
              Change status
            </p>
            {APPLICATION_STATUSES.map((option) => {
              const selected = status === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={busy}
                  onClick={() => {
                    close();
                    if (option !== status) onSelect(option);
                  }}
                  className="flex min-h-11 w-full items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--color-bg)] focus-visible:bg-[var(--color-bg)] focus-visible:outline-none disabled:opacity-60"
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${APPLICATION_STATUS_DOT_CLASSES[option]}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[length:var(--font-body)] ${selected ? 'font-semibold text-[var(--color-title)]' : 'font-medium text-[var(--color-text)]'}`}>
                      {APPLICATION_STATUS_LABELS[option]}
                    </span>
                    <span className="block text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                      {APPLICATION_STATUS_DESCRIPTIONS[option]}
                    </span>
                  </span>
                  {selected && <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
