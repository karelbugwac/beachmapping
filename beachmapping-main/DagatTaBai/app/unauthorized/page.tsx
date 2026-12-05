import type { Metadata } from 'next';
import { ErrorState, ERROR_PAGES } from '@/components/ui/error-state';

export const metadata: Metadata = {
  title: '403 · Access denied | Dagat Ta Bai',
};

export default function UnauthorizedPage() {
  return <ErrorState {...ERROR_PAGES['403']} />;
}
