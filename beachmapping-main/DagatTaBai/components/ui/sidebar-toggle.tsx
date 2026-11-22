'use client';

import { useCallback, useEffect, useRef, useState, type FocusEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft } from 'lucide-react';

interface SidebarToggleProps {
  collapsed: boolean;
  onToggle: () => void;
  controls: string;
}

export function SidebarToggle({
  collapsed,
  onToggle,
  controls,
}: SidebarToggleProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipTimerRef = useRef<number | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<{ left: number; top: number } | null>(null);
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  const hideTooltip = () => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
    setTooltipPosition(null);
  };

  const updateTooltipPosition = useCallback(() => {
    const button = buttonRef.current;
    if (!button) return;

    const rect = button.getBoundingClientRect();
    setTooltipPosition({
      left: rect.right + 8,
      top: rect.top + rect.height / 2,
    });
  }, []);

  const scheduleTooltip = () => {
    hideTooltip();
    tooltipTimerRef.current = window.setTimeout(updateTooltipPosition, 200);
  };

  const showTooltipForKeyboardFocus = (event: FocusEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.matches(':focus-visible')) return;
    updateTooltipPosition();
  };

  const tooltipVisible = tooltipPosition !== null;

  useEffect(() => {
    if (!tooltipVisible) return;

    window.addEventListener('resize', updateTooltipPosition);
    window.addEventListener('scroll', updateTooltipPosition, true);
    return () => {
      window.removeEventListener('resize', updateTooltipPosition);
      window.removeEventListener('scroll', updateTooltipPosition, true);
    };
  }, [tooltipVisible, updateTooltipPosition]);

  useEffect(() => () => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
    }
  }, []);

  return (
    <>
      <div className="pointer-events-none absolute right-0 top-5 z-30 hidden translate-x-1/2 lg:block">
        <button
          ref={buttonRef}
          type="button"
          aria-label={label}
          aria-expanded={!collapsed}
          aria-controls={controls}
          aria-describedby={tooltipPosition ? 'sidebar-toggle-tooltip' : undefined}
          className="group relative flex h-8 w-8 pointer-events-auto items-center justify-center rounded-full border border-brand-sand-300 bg-white text-brand-navy-500 shadow-[0_2px_6px_rgba(18,65,104,0.14)] transition-[background-color,border-color,color,box-shadow,transform] duration-150 hover:border-brand-navy-500 hover:bg-brand-navy-500 hover:text-white hover:shadow-[0_3px_9px_rgba(18,65,104,0.22)] active:scale-95 active:border-brand-navy-600 active:bg-brand-navy-600 active:text-white focus-visible:border-brand-navy-500 focus-visible:bg-brand-navy-500 focus-visible:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:active:scale-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-brand-navy-500 dark:hover:bg-brand-navy-500 dark:focus-visible:border-brand-navy-500 dark:focus-visible:bg-brand-navy-500 before:absolute before:-inset-2.5 before:rounded-full before:content-['']"
          onClick={onToggle}
          onPointerEnter={(event) => {
            if (event.pointerType === 'touch' || !window.matchMedia('(hover: hover)').matches) return;
            scheduleTooltip();
          }}
          onPointerLeave={hideTooltip}
          onFocus={showTooltipForKeyboardFocus}
          onBlur={hideTooltip}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              hideTooltip();
            }
          }}
        >
          <ChevronLeft
            aria-hidden="true"
            className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${collapsed ? 'rotate-180' : ''}`}
            strokeWidth={2.5}
          />
        </button>
      </div>
      {tooltipPosition && typeof document !== 'undefined' && createPortal(
        <div
          id="sidebar-toggle-tooltip"
          role="tooltip"
          className="pointer-events-none fixed z-[39] -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-md"
          style={{ left: tooltipPosition.left, top: tooltipPosition.top }}
        >
          <span
            aria-hidden="true"
            className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900"
          />
          <span className="relative">{label}</span>
        </div>,
        document.body
      )}
    </>
  );
}
