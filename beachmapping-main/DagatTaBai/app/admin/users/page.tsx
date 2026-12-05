'use client';

import React, { Suspense } from 'react';
import { AdminAccountManagement } from '@/components/admin/accmanagement';

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto space-y-5" aria-busy="true" aria-label="Loading User Management Console">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <div className="skeleton h-9 w-56" />
              <div className="skeleton h-4 w-72 max-w-full" />
            </div>
            <div className="skeleton h-11 w-40 !rounded-xl" />
          </div>
          <div className="ui-card container-box space-y-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="skeleton h-12 w-full" />
            ))}
          </div>
        </div>
      }
    >
      <AdminAccountManagement />
    </Suspense>
  );
}
