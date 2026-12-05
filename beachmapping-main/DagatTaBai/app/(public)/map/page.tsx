import { Suspense } from 'react';
import MapPageClient from './map-client';

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div
          className="relative w-full h-[calc(100dvh-var(--navbar-height))] overflow-hidden bg-[var(--color-bg)] p-3 sm:p-4"
          role="status"
          aria-label="Loading map"
        >
          <div className="max-w-2xl mx-auto flex items-center gap-2 mb-3">
            <div className="skeleton h-11 flex-1 !rounded-full" />
            <div className="skeleton h-11 w-28 !rounded-full" />
          </div>
          <div className="skeleton w-full h-[calc(100%-3.5rem)] !rounded-2xl" />
        </div>
      }
    >
      <MapPageClient />
    </Suspense>
  );
}
