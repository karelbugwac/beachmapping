'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { LogoLoader } from '@/components/ui/logo-loader';

function isExcludedRoute(path?: string | null): boolean {
  if (!path) return false;
  return (
    path.startsWith('/admin') ||
    path.startsWith('/owner') ||
    path.startsWith('/staff')
  );
}

export function PageLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const timers = useRef<number[]>([]);
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const previousRoute = useRef(routeKey);

  const clearTimers = () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  };

  // Route change completion
  useEffect(() => {
    if (previousRoute.current === routeKey) return;
    previousRoute.current = routeKey;
    if (!loading) return;

    clearTimers();
    const timer = window.setTimeout(() => {
      setVisible(false);
      const hideTimer = window.setTimeout(() => {
        setLoading(false);
      }, 300);
      timers.current.push(hideTimer);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [routeKey, loading]);

  // Intercept navigation link clicks on user-side pages
  useEffect(() => {
    if (isExcludedRoute(pathname)) {
      setLoading(false);
      setVisible(false);
      return;
    }

    const handleClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target.closest('a') : null;
      if (!target) return;

      const href = target.getAttribute('href');
      const targetAttr = target.getAttribute('target');

      // Do NOT trigger loader for external links, anchors, or admin/owner routes
      if (
        href &&
        href.startsWith('/') &&
        !href.startsWith('//') &&
        !href.startsWith('/#') &&
        targetAttr !== '_blank' &&
        !isExcludedRoute(href) &&
        href !== `${pathname}${window.location.search}` &&
        href !== pathname
      ) {
        clearTimers();
        setLoading(true);
        setVisible(true);

        // Safety fallback: auto-dismiss after 4s so UI never gets permanently blocked
        const fallbackTimer = window.setTimeout(() => {
          setVisible(false);
          setLoading(false);
        }, 4000);
        timers.current = [fallbackTimer];
      }
    };

    document.addEventListener('click', handleClick);
    return () => {
      document.removeEventListener('click', handleClick);
      clearTimers();
    };
  }, [pathname]);

  // NEVER render on admin or beach owner pages
  if (isExcludedRoute(pathname)) {
    return null;
  }

  if (!loading && !visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-white/80 dark:bg-black/80 backdrop-blur-sm transition-opacity duration-300 pointer-events-none ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      aria-hidden="true"
    >
      <LogoLoader size="md" />
    </div>
  );
}
