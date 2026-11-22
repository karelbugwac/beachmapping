'use client';

import React, { useState, useEffect } from 'react';
import { Sidebar } from './sidebar';
import { usePathname } from 'next/navigation';

interface AppShellProps {
  children: React.ReactNode;
  operatorName?: string;
  beachName?: string;
  beachSlug?: string;
  isOpenNow?: boolean;
  openingHours?: string;
  reviewCount?: number;
  unreadNotifications?: number;
}

export function AppShell({
  children,
  beachName = 'Your Beach',
  reviewCount = 0,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [isCompactScreen, setIsCompactScreen] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const compactScreen = window.matchMedia('(max-width: 807px)');
    const syncScreenSize = () => {
      setIsCompactScreen(compactScreen.matches);
      if (compactScreen.matches) setCollapsed(true);
    };

    syncScreenSize();
    compactScreen.addEventListener('change', syncScreenSize);
    return () => compactScreen.removeEventListener('change', syncScreenSize);
  }, []);

  // Load sidebar collapsed preference
  useEffect(() => {
    let timer: number | undefined;
    try {
      const saved = localStorage.getItem('dtb_owner_sidebar_collapsed');
      if (saved === 'true') {
        timer = window.setTimeout(() => setCollapsed(true), 0);
      }
    } catch {
      // Ignore
    }
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setPageLoading(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (!pageLoading) return;
    const timer = window.setTimeout(() => setPageLoading(false), 10000);
    return () => window.clearTimeout(timer);
  }, [pageLoading]);

  const handleNavigationStart = (event: React.MouseEvent<HTMLElement>) => {
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
    ) return;

    const target = event.target as HTMLElement;
    const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
    if (!anchor || anchor.target === '_blank') return;

    const destination = new URL(anchor.href, window.location.href);
    if (destination.origin === window.location.origin && destination.pathname !== pathname) {
      setPageLoading(true);
    }
  };

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dtb_owner_sidebar_collapsed', String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  return (
    <div
      onClickCapture={handleNavigationStart}
      className="min-h-screen w-full font-sans text-slate-900 transition-colors duration-200 dark:text-neutral-100"
    >
      {/* Owner navigation */}
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
        reviewCount={reviewCount}
        beachName={beachName}
      />

      <div
        className={`min-h-screen min-w-0 bg-[#FAF6EE] transition-[margin-left] duration-200 dark:bg-neutral-950 ${
          isCompactScreen || collapsed ? 'ml-20' : 'ml-[248px]'
        }`}
      >
        {pageLoading && (
          <div className="fixed top-0 left-0 right-0 h-1 bg-brand-navy-500 dark:bg-brand-teal-600 z-[100] overflow-hidden">
            <div className="h-full w-1/2 bg-brand-teal-400 animate-[progress_1s_ease-in-out_infinite]" />
          </div>
        )}

        <main
          className="min-h-screen w-full max-w-full p-4 sm:p-6 lg:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
