'use client';

import React, { useEffect, useRef } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/** Shared border radius token for 6-digit PIN boxes and their primary action button. */
export const PIN_CONTROL_RADIUS = 'rounded-2xl';

export interface PinInputProps {
  digits: string[];
  onDigitsChange: (nextDigits: string[]) => void;
  showPin?: boolean;
  autoFocus?: boolean;
  error?: boolean;
  errorShakeKey?: number;
  disabled?: boolean;
  autoComplete?: string;
  labelPrefix?: string;
  idPrefix?: string;
  ariaDescribedBy?: string;
  className?: string;
}

/**
 * Six-digit numeric PIN input boxes with auto-advance, arrow navigation,
 * paste distribution, focus ring styling, and error shake feedback.
 */
export function PinInput({
  digits,
  onDigitsChange,
  showPin = false,
  autoFocus = false,
  error = false,
  errorShakeKey = 0,
  disabled = false,
  autoComplete,
  labelPrefix = 'PIN digit',
  idPrefix,
  ariaDescribedBy,
  className = '',
}: PinInputProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const rowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!autoFocus) return;

    const timer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 100);

    return () => clearTimeout(timer);
  }, [autoFocus]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row || !error || errorShakeKey <= 0) return;

    row.classList.remove('animate-pin-shake');
    // Force reflow so consecutive wrong-PIN submissions replay the shake animation.
    void row.offsetWidth;
    row.classList.add('animate-pin-shake');

    const timer = setTimeout(() => {
      row.classList.remove('animate-pin-shake');
    }, 380);

    return () => {
      clearTimeout(timer);
      row.classList.remove('animate-pin-shake');
    };
  }, [error, errorShakeKey]);

  const handleDigitChange = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '');

    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      onDigitsChange(next);
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      const next = [...digits];

      chars.forEach((c, i) => {
        next[i] = c;
      });

      onDigitsChange(next);

      const nextFocus = Math.min(chars.length, 5);
      inputRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned[0];
    onDigitsChange(next);

    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();

    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);

    if (!pasted) return;

    const next = [...digits];

    pasted.split('').forEach((c, i) => {
      next[i] = c;
    });

    onDigitsChange(next);

    const nextFocus = Math.min(pasted.length, 5);
    inputRefs.current[nextFocus]?.focus();
  };

  const boxBaseClass = `w-full h-[58px] sm:h-[66px] text-center text-xl sm:text-2xl font-bold font-mono ${PIN_CONTROL_RADIUS} border-[1.5px] transition-all duration-150 focus:!outline-none focus-visible:!outline-none focus:ring-4 focus:ring-brand-teal-400/30 focus-visible:ring-4 focus-visible:ring-brand-teal-400/30 disabled:cursor-not-allowed disabled:opacity-60`;

  return (
    <div
      ref={rowRef}
      className={`grid grid-cols-6 gap-2 sm:gap-2.5 w-full ${className}`.trim()}
    >
      {digits.map((digit, i) => {
        const surfaceClass = digit
          ? 'bg-brand-navy-50/20 text-brand-navy-600 dark:bg-[#1F2626] dark:text-brand-teal-300'
          : 'bg-white text-slate-900 dark:bg-[#191E1E] dark:text-white';

        const borderClass = error
          ? 'border-red-500 dark:border-red-400 focus:border-red-500 focus-visible:border-red-500 dark:focus:border-red-400 dark:focus-visible:border-red-400 focus:ring-red-500/25 focus-visible:ring-red-500/25'
          : digit
            ? 'border-brand-navy-400 dark:border-white/35 focus:border-brand-teal-400 focus-visible:border-brand-teal-400 dark:focus:border-brand-teal-300 dark:focus-visible:border-brand-teal-300'
            : 'border-slate-300 dark:border-white/15 focus:border-brand-teal-400 focus-visible:border-brand-teal-400 dark:focus:border-brand-teal-300 dark:focus-visible:border-brand-teal-300';

        return (
          <input
            key={i}
            id={idPrefix ? `${idPrefix}-${i}` : undefined}
            ref={(el) => {
              inputRefs.current[i] = el;
            }}
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={1}
            required
            disabled={disabled}
            autoComplete={autoComplete}
            value={digit}
            aria-label={`${labelPrefix} ${i + 1} of 6`}
            aria-invalid={error || undefined}
            aria-describedby={ariaDescribedBy}
            onChange={(e) => handleDigitChange(i, e.target.value)}
            onKeyDown={(e) => handleDigitKeyDown(i, e)}
            onPaste={handleDigitPaste}
            className={`${boxBaseClass} ${surfaceClass} ${borderClass}`}
          />
        );
      })}
    </div>
  );
}

export interface PinVisibilityToggleProps {
  showPin: boolean;
  onToggle: () => void;
  className?: string;
}

/** Accessible 44px-tall Show/Hide PIN toggle button. */
export function PinVisibilityToggle({
  showPin,
  onToggle,
  className = '',
}: PinVisibilityToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
      aria-pressed={showPin}
      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-[length:var(--font-button)] font-semibold text-slate-500 hover:text-brand-navy-500 dark:text-neutral-400 dark:hover:text-brand-teal-300 focus-visible:!outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 transition-colors cursor-pointer ${className}`.trim()}
    >
      {showPin ? (
        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
      ) : (
        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
      )}
      <span>{showPin ? 'Hide PIN' : 'Show PIN'}</span>
    </button>
  );
}
