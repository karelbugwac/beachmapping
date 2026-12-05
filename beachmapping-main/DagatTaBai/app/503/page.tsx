import type { Metadata } from 'next';
import { ErrorState, ERROR_PAGES } from '@/components/ui/error-state';

export const metadata: Metadata = {
  title: '503 · Service unavailable | Dagat Ta Bai',
};

export default function ServiceUnavailablePage() {
  return <ErrorState {...ERROR_PAGES['503']} />;
}
