'use client';

import { useEffect } from 'react';
import { ErrorState, ERROR_PAGES } from '@/components/ui/error-state';

export default function AdminError({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Admin Portal Error:', error);
  }, [error]);

  return <ErrorState {...ERROR_PAGES['500']} />;
}
