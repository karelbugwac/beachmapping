'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  FACILITY_CATEGORY_CONFIG,
  type FacilityCategory,
  getFacilityCategoryLabel,
} from '@/lib/utils/facility-categories';

interface FacilityCategorySelectProps {
  value: FacilityCategory | string;
  onChange: (value: FacilityCategory) => void;
}

const OPTIONS = Object.entries(FACILITY_CATEGORY_CONFIG)
  .filter(([, option]) => !('selectable' in option) || option.selectable !== false)
  .map(([value, option]) => ({ value: value as FacilityCategory, label: option.label }));

export function FacilityCategorySelect({ value, onChange }: FacilityCategorySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, OPTIONS.findIndex((option) => option.value === value))
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedIndex = OPTIONS.findIndex((option) => option.value === value);
  const selectedLabel = OPTIONS[selectedIndex]?.label ?? getFacilityCategoryLabel(value);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const chooseOption = (index: number) => {
    const option = OPTIONS[index];
    if (!option) return;
    onChange(option.value);
    setActiveIndex(index);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label="Facility category"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls="facility-category-options"
        aria-activedescendant={isOpen ? `facility-category-option-${activeIndex}` : undefined}
        onClick={() => {
          setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
          setIsOpen((open) => !open);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!isOpen) {
              setIsOpen(true);
              setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
            } else {
              setActiveIndex((index) => (index + 1) % OPTIONS.length);
            }
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!isOpen) {
              setIsOpen(true);
              setActiveIndex(selectedIndex >= 0 ? selectedIndex : OPTIONS.length - 1);
            } else {
              setActiveIndex((index) => (index - 1 + OPTIONS.length) % OPTIONS.length);
            }
          } else if (event.key === 'Home') {
            event.preventDefault();
            setActiveIndex(0);
          } else if (event.key === 'End') {
            event.preventDefault();
            setActiveIndex(OPTIONS.length - 1);
          } else if (event.key === 'Enter' && isOpen) {
            event.preventDefault();
            chooseOption(activeIndex);
          } else if (event.key === ' ' && isOpen) {
            event.preventDefault();
            chooseOption(activeIndex);
          }
        }}
        className="ui-field flex w-full items-center justify-between text-left font-medium hover:border-[var(--field-focus)]"
      >
        <span className="inline-flex max-w-full items-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1 text-[length:var(--font-feedback)] font-medium text-[var(--color-title)]">
          <span className="truncate">{selectedLabel}</span>
        </span>
        <ChevronDown className={`ml-3 h-4 w-4 shrink-0 text-[var(--color-text-secondary)] transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {isOpen && (
        <div
          id="facility-category-options"
          role="listbox"
          aria-label="Facility categories"
          className="absolute left-0 right-0 z-30 mt-2 max-h-64 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-xl"
        >
          {OPTIONS.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            return (
              <button
                key={option.value}
                id={`facility-category-option-${index}`}
                type="button"
                tabIndex={-1}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => chooseOption(index)}
                className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[length:var(--font-card-body)] transition-colors ${
                  isSelected
                    ? 'bg-[var(--color-bg)] font-semibold text-[var(--field-focus)]'
                    : isActive
                      ? 'bg-[var(--color-bg)] text-[var(--color-title)]'
                      : 'text-[var(--color-text)] hover:bg-[var(--color-bg)]'
                }`}
              >
                <span>{option.label}</span>
                {isSelected && <Check className="ml-3 h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
