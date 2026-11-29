'use client';

import { useState, useEffect, useCallback } from 'react';

export type Theme = 'light' | 'dark';

export const WAVE_DURATION = 250;

export interface WaveFrame {
  rootClip: string;
  seaClip: string;
  foamClip: string;
  boatTransform: string;
}

export function frameAt(): WaveFrame {
  return {
    rootClip: '',
    seaClip: '',
    foamClip: '',
    boatTransform: '',
  };
}

function applyThemeToDOM(theme: Theme) {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem('dtb_theme', theme);
  } catch {}
}

export function useWaveThemeToggle() {
  const [theme, setThemeState] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Initialize theme from localStorage or system preference on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('dtb_theme') as Theme | null;
      if (stored === 'dark' || stored === 'light') {
        setThemeState(stored);
        applyThemeToDOM(stored);
      } else {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        const initialTheme: Theme = prefersDark ? 'dark' : 'light';
        setThemeState(initialTheme);
        applyThemeToDOM(initialTheme);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    } finally {
      setMounted(true);
    }
  }, []);

  const setThemeWithTransition = useCallback(
    async (nextTheme: Theme) => {
      if (nextTheme === theme) return;
      setIsTransitioning(true);

      // Check if browser supports standard View Transitions API
      const hasViewTransition =
        typeof document !== 'undefined' &&
        'startViewTransition' in document &&
        typeof (document as any).startViewTransition === 'function';

      if (hasViewTransition) {
        try {
          const transition = (document as any).startViewTransition(() => {
            setThemeState(nextTheme);
            applyThemeToDOM(nextTheme);
          });
          await transition.finished.catch(() => {});
        } catch {
          setThemeState(nextTheme);
          applyThemeToDOM(nextTheme);
        } finally {
          setIsTransitioning(false);
        }
      } else {
        // Standard smooth fallback
        setThemeState(nextTheme);
        applyThemeToDOM(nextTheme);
        setIsTransitioning(false);
      }
    },
    [theme]
  );

  const toggleTheme = useCallback(() => {
    const nextTheme: Theme = theme === 'light' ? 'dark' : 'light';
    void setThemeWithTransition(nextTheme);
  }, [theme, setThemeWithTransition]);

  const setTheme = useCallback(
    (newTheme: Theme) => {
      void setThemeWithTransition(newTheme);
    },
    [setThemeWithTransition]
  );

  return {
    theme,
    toggleTheme,
    setTheme,
    isTransitioning,
    mounted,
  };
}
