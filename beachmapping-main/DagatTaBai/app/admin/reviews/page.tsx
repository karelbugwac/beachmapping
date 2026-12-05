'use client';

import React, { Suspense } from 'react';
import { UserModerationHub } from '@/components/admin/users';

export default function AdminReviewsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto space-y-6" aria-busy="true" aria-label="Loading Review Moderation Console">
          <div className="space-y-2">
            <div className="skeleton h-9 w-64" />
            <div className="skeleton h-4 w-80 max-w-full" />
          </div>
          <div className="skeleton h-14 w-full !rounded-2xl" />
          <div className="ui-card container-box space-y-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="skeleton h-12 w-full" />
            ))}
          </div>
        </div>
      }
    >
      <UserModerationHub initialTab="reviews" />
    </Suspense>
  );
}
