import { ErrorState, ERROR_PAGES } from '@/components/ui/error-state';

export default function NotFound() {
  return <ErrorState {...ERROR_PAGES['404']} />;
}
