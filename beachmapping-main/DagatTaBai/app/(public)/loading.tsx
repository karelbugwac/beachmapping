'use client';

import React from 'react';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

export default function Loading() {
  const showSkeleton = useDelayedLoading(true, 300);

  if (!showSkeleton) {
    return <div className="min-h-[70vh] bg-[var(--color-bg)]" aria-hidden="true" />;
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] px-4 py-8 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading page content">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* Hero / header shape */}
        <div className="skeleton h-52 sm:h-64 w-full !rounded-2xl" />

        {/* Section heading lines */}
        <div className="space-y-2.5 max-w-md">
          <div className="skeleton h-7 w-56" />
          <div className="skeleton h-4 w-80 max-w-full" />
        </div>

        {/* 3-column card grid shape */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="ui-card overflow-hidden">
              <div className="skeleton h-48 sm:h-52 w-full !rounded-none" />
              <div className="container-box space-y-3">
                <div className="skeleton h-5 w-2/3" />
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-4/5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
