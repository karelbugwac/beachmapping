'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Sidebar } from './sidebar';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { ThemeToggle } from '@/components/themetoggle';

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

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
    const timer = window.setTimeout(() => {
      setPageLoading(false);
      setMobileOpen(false);
    }, 0);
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

  const closeMobileMenu = () => {
    setMobileOpen(false);
    mobileMenuButtonRef.current?.focus();
  };

  return (
    <div
      onClickCapture={handleNavigationStart}
      className="h-screen h-[100dvh] w-full flex overflow-hidden bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200"
    >
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobileMenu}
        onToggleCollapse={handleToggleCollapse}
        reviewCount={reviewCount}
        beachName={beachName}
      />

      <div className="flex-1 flex flex-col h-screen h-[100dvh] min-w-0 overflow-hidden bg-[var(--color-bg)]">
        {pageLoading && (
          <div className="fixed top-0 left-0 right-0 h-1 bg-[var(--color-border)] z-[100] overflow-hidden">
            <div className="h-full w-1/2 bg-[var(--field-focus)] animate-pulse" />
          </div>
        )}

        {/* Mobile Header (matches Admin shell & unified navbar tokens) */}
        <div className="lg:hidden px-4 py-3 ui-navbar flex items-center justify-between flex-shrink-0">
          <button
            type="button"
            ref={mobileMenuButtonRef}
            onClick={() => {
              setCollapsed(false);
              setMobileOpen(true);
            }}
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-[var(--navbar-text)] transition-colors hover:bg-[var(--color-surface)] cursor-pointer"
            aria-label="Open sidebar"
            aria-expanded={mobileOpen}
            aria-controls="owner-navigation"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span className="text-[length:var(--font-button)] font-medium">Menu</span>
          </button>

          <span className="ui-wordmark truncate max-w-[50vw]">
            {beachName}
          </span>

          <ThemeToggle />
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
