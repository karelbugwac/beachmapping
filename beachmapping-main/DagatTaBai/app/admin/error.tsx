'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, LayoutDashboard, LogOut } from 'lucide-react';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Admin Portal Error:', error);
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="ui-modal w-full max-w-md text-center">
        <div className="w-12 h-12 rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)] mx-auto flex items-center justify-center mb-4">
          <AlertTriangle className="w-6 h-6" />
        </div>

        <h1 className="ui-modal-title mb-2">
          Admin Portal Error
        </h1>

        <p className="ui-modal-body mb-6">
          {error.message || 'An unexpected error occurred while loading this administrative section.'}
        </p>

        {error.digest && (
          <p className="text-xs font-mono text-[var(--color-text-secondary)] mb-6 bg-[var(--color-bg)] py-1.5 px-2.5 rounded-lg border border-[var(--color-border)]">
            Error ID: {error.digest}
          </p>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-primary w-full sm:w-auto gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Try Again</span>
          </button>

          <Link
            href="/admin/dashboard"
            className="btn-secondary w-full sm:w-auto gap-2"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Dashboard</span>
          </Link>

          <Link
            href="/admin/login"
            className="w-full sm:w-auto inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--color-danger-border)] hover:bg-[var(--color-danger-bg)] text-[var(--color-danger)] text-[length:var(--font-btn)] font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Login</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

