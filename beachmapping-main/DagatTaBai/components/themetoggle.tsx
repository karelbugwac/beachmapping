'use client';

import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '@/components/themeprovider';

interface ThemeToggleProps {
  className?: string;
  variant?: 'minimal' | 'drawer';
  isTransparent?: boolean;
}

export function ThemeToggle({ className = '', variant = 'minimal', isTransparent = false }: ThemeToggleProps) {
  const { theme, toggleTheme, isTransitioning, mounted } = useTheme();
  const isDark = mounted && theme === 'dark';

  if (variant === 'drawer') {
    return (
      <div className={`w-full flex items-center justify-between py-1 ${className}`}>
        <span className="text-[length:var(--font-label)] font-medium text-[var(--color-text)]">
          {isDark ? 'Dark Mode' : 'Light Mode'}
        </span>

        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          onClick={toggleTheme}
          disabled={isTransitioning}
          className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border border-[var(--color-border)] p-0.5 transition-colors duration-200 disabled:opacity-50 ${
            isDark ? 'bg-[var(--color-surface)]' : 'bg-[var(--color-surface)]'
          }`}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <span
            className={`pointer-events-none inline-flex h-6 w-6 transform items-center justify-center rounded-full bg-[var(--color-title)] text-[var(--color-bg)] transition duration-200 ${
              isDark ? 'translate-x-6' : 'translate-x-0'
            }`}
          >
            {isDark ? (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      disabled={isTransitioning}
      className={`group relative flex items-center justify-center w-11 h-11 rounded-xl transition-colors duration-150 cursor-pointer disabled:opacity-50 select-none ${
        isTransparent
          ? 'text-white hover:bg-white/15'
          : 'text-[var(--navbar-text)] hover:bg-[var(--color-surface)]'
      } ${className}`}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      <span className="sr-only">{isDark ? 'Switch to light mode' : 'Switch to dark mode'}</span>
      {isDark ? (
        <Sun className="w-5 h-5" aria-hidden="true" />
      ) : (
        <Moon
          className={`w-5 h-5 ${
            isTransparent ? 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]' : 'text-[var(--navbar-text)]'
          }`}
          aria-hidden="true"
        />
      )}
    </button>
  );
}

export default ThemeToggle;
