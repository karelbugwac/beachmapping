'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { AppShell } from '@/components/owner/app';
import type { BeachRecord } from '@/lib/db/beaches';
import { useRealtimeSync } from '@/lib/realtime-sync';
import { isApprovedOwnerRole, isPublicPortalDeployment } from '@/lib/security/portal-mode';

function parseOpeningHours(hours: any): string {
  if (!hours) return 'Hours not provided';
  if (typeof hours === 'string') return hours;
  if (typeof hours === 'object') {
    const list = Object.values(hours).filter((h: any) => h && h !== 'CLOSE' && h !== 'Closed');
    if (list.length > 0) return String(list[0]);
  }
  return 'Hours not provided';
}

export default function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [beach, setBeach] = useState<BeachRecord | null>(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [operatorEmail, setOperatorEmail] = useState('');
  const [roleVerified, setRoleVerified] = useState(false);

  // If on login page, render plain full-screen login card without sidebar
  const isLoginPage = pathname === '/owner/login';

  const fetchShellData = () => {
    if (isLoginPage) return;

    const publicDeployment = isPublicPortalDeployment();

    Promise.all([
      fetch('/api/owner/beach').then((res) => (res.ok ? res.json() : [])),
      fetch('/api/owner/reviews').then((res) => (res.ok ? res.json() : null)),
      fetch('/api/auth/session', { cache: 'no-store' }).then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([beaches, reviews, session]) => {
        const user = session?.user;
        if (!user) {
          window.location.replace(publicDeployment ? '/403' : '/owner/login');
          return;
        }
        const canAccessOwner = publicDeployment
          ? isApprovedOwnerRole(user.role)
          : (isApprovedOwnerRole(user.role) || user.role === 'admin');
        if (!canAccessOwner) {
          window.location.replace('/403');
          return;
        }
        setRoleVerified(true);
        if (Array.isArray(beaches) && beaches.length > 0) {
          setBeach(beaches[0]);
        }
        if (reviews && typeof reviews.totalReviews === 'number') {
          setReviewCount(reviews.totalReviews);
        }
        if (user.email) {
          setOperatorEmail(user.email);
        }
      })
      .catch(() => {
        // Fallback gracefully if database or network is warming up
      });
  };

  useEffect(() => {
    fetchShellData();
  }, [isLoginPage]);

  useRealtimeSync(() => {
    fetchShellData();
  }, { enabled: !isLoginPage });

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (!roleVerified) {
    return <div className="min-h-screen bg-[var(--color-bg)]" aria-busy="true" aria-label="Verifying access" />;
  }

  return (
    <AppShell
      beachName={beach?.name || 'Your Beach'}
      beachSlug={beach?.slug || beach?.id}
      openingHours={parseOpeningHours(beach?.openinghours)}
      reviewCount={reviewCount}
      unreadNotifications={0}
      operatorEmail={operatorEmail}
    >
      {children}
    </AppShell>
  );
}
