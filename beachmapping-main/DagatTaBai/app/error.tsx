'use client';

import { useEffect } from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled Global Error:', error);
  }, [error]);

  return (
    <div className="fixed inset-0 z-[9999] bg-[var(--color-bg)] text-[var(--color-text)] flex items-center justify-center px-4">
      <div className="relative z-10 text-center max-w-sm w-full">
        <div className="mb-6 flex justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
            <AlertTriangle className="w-7 h-7" />
          </div>
        </div>

        <h1 className="text-[length:var(--font-h1)] font-bold text-[var(--color-title)] mb-3 tracking-tight">
          Something went wrong
        </h1>
        <p className="text-[length:var(--font-body)] text-[var(--color-text)] mb-5 leading-relaxed max-w-xs mx-auto">
          Our team is investigating.
        </p>

        <div className="flex justify-center mb-4">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-primary rounded-full gap-2 px-8"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try again</span>
          </button>
        </div>

        {error.digest && (
          <p className="ui-feedback text-[var(--color-text-secondary)] font-mono">
            Error ID: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
