import Link from 'next/link';
import { Home } from 'lucide-react';
import { CoastalIllustration } from '@/components/ui/coastal-empty-state';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center bg-[var(--color-bg)] px-4 py-16">
      <div className="text-center max-w-md">
        <CoastalIllustration variant="not-found" className="w-60 h-40 mx-auto mb-3" />
        <h1 className="text-[length:var(--font-h1)] font-bold text-[var(--color-title)] mb-2">404</h1>
        <h2 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)] mb-2">Coast Not Found</h2>
        <p className="text-[length:var(--font-body)] text-[var(--color-text)] mb-6">
          The beach or page you are looking for has drifted away or does not exist.
        </p>
        <Link
          href="/"
          className="btn-primary gap-2"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          <span>Return Home</span>
        </Link>
      </div>
    </div>
  );
}
