import type { Metadata } from 'next';
import { ErrorState, ERROR_PAGES } from '@/components/ui/error-state';

export const metadata: Metadata = {
  title: '500 · Server error | Dagat Ta Bai',
};

export default function ServerErrorPage() {
  return <ErrorState {...ERROR_PAGES['500']} />;
}
