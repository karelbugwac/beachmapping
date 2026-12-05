'use client';

import { useEffect, useState } from 'react';

/**
 * Delays showing a skeleton loader until loading has persisted past `delayMs` (default 300ms),
 * avoiding jarring split-second flashes when data resolves quickly.
 */
export function useDelayedLoading(loading: boolean, delayMs = 300): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!loading) {
      const resetId = window.setTimeout(() => setVisible(false), 0);
      return () => window.clearTimeout(resetId);
    }

    const timerId = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);

    return () => window.clearTimeout(timerId);
  }, [loading, delayMs]);

  return loading && visible;
}
