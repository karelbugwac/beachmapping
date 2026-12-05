import Link from 'next/link';
import { ShieldAlert, Home, LogIn } from 'lucide-react';

export default function UnauthorizedPage() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-[var(--color-bg)] px-4 py-16">
      <div className="ui-modal text-center max-w-md w-full">
        <div className="w-14 h-14 bg-[var(--color-danger-bg)] text-[var(--color-danger)] rounded-full flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)] mb-2">403: Access Restricted</h1>
        <p className="text-[length:var(--font-body)] text-[var(--color-text)] mb-6">
          You do not have the required permissions to view this portal or dashboard. Please sign in with an authorized account.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="btn-secondary w-full sm:w-auto gap-2"
          >
            <Home className="w-4 h-4" />
            <span>Return Home</span>
          </Link>
          <Link
            href="/owner/login"
            className="btn-primary w-full sm:w-auto gap-2"
          >
            <LogIn className="w-4 h-4" />
            <span>Owner Login</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
