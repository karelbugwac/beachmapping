'use client';

import { useEffect } from 'react';
import { isApprovedOwnerRole, isPublicPortalDeployment } from '@/lib/security/portal-mode';

const KNOWN_OWNER_ROUTES = new Set([
  '/owner/account',
  '/owner/beach',
  '/owner/dashboard',
  '/owner/links',
  '/owner/reset-pin',
  '/owner/reviews',
]);

function isKnownAdminRoute(pathname: string): boolean {
  return (
    pathname === '/admin' ||
    pathname === '/admin/account' ||
    pathname === '/admin/applications' ||
    pathname.startsWith('/admin/applications/') ||
    pathname === '/admin/audit-logs' ||
    pathname === '/admin/beaches' ||
    pathname === '/admin/dashboard' ||
    pathname === '/admin/reviews' ||
    pathname === '/admin/users'
  );
}

function getProtectedPortal(pathname: string): 'admin' | 'owner' | 'user' | null {
  const normalized = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (normalized === '/admin/login' || normalized === '/owner/login') return null;
  if (isKnownAdminRoute(normalized)) return 'admin';
  if (KNOWN_OWNER_ROUTES.has(normalized)) return 'owner';
  if (normalized === '/profile' || normalized.startsWith('/profile/')) return 'user';
  if (normalized === '/apply/status' || normalized.startsWith('/apply/status/')) return 'user';
  if (normalized === '/notifications' || normalized.startsWith('/notifications/')) return 'user';
  return null;
}

function getLoginPath(portal: 'admin' | 'owner' | 'user', pathname: string) {
  if (isPublicPortalDeployment() && (portal === 'admin' || portal === 'owner')) {
    return '/403';
  }
  const loginPath = portal === 'admin' ? '/admin/login' : portal === 'owner' ? '/owner/login' : '/login';
  const redirect = `${pathname}${window.location.search}`;
  return `${loginPath}?redirect=${encodeURIComponent(redirect)}`;
}

export function PageRestorationGuard() {
  useEffect(() => {
    let active = true;
    let validationSequence = 0;

    const validatePortal = (portal: 'admin' | 'owner' | 'user') => {
      const currentSequence = ++validationSequence;
      void fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' })
        .then(async (response) => {
          if (!response.ok) throw new Error('Session verification failed.');
          const result: {
            user?: {
              role?: string;
              status?: string;
              suspensionreason?: string | null;
              statusreasontype?: string | null;
              suspensionendsat?: string | null;
            } | null;
          } = await response.json();
          if (currentSequence !== validationSequence) return;
          if (!result.user) {
            window.location.replace(getLoginPath(portal, window.location.pathname));
            return;
          }
          if (result.user.status === 'suspended') {
            void fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
            const params = new URLSearchParams({ error: 'account_disabled' });
            if (result.user.suspensionreason) params.set('reason', result.user.suspensionreason);
            if (result.user.statusreasontype) params.set('reasontype', result.user.statusreasontype);
            if (result.user.suspensionendsat) params.set('suspendeduntil', result.user.suspensionendsat);
            const targetLogin = portal === 'owner' && !isPublicPortalDeployment() ? '/owner/login' : '/login';
            window.location.replace(`${targetLogin}?${params.toString()}`);
            return;
          }
          if (portal === 'admin' && (isPublicPortalDeployment() || result.user.role !== 'admin')) {
            window.location.replace('/403');
            return;
          }
          if (
            portal === 'owner' &&
            !(isApprovedOwnerRole(result.user.role) || (!isPublicPortalDeployment() && result.user.role === 'admin'))
          ) {
            window.location.replace('/403');
            return;
          }
        })
        .catch(() => {
          if (active && currentSequence === validationSequence) {
            window.location.replace(getLoginPath(portal, window.location.pathname));
          }
        });
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      const portal = getProtectedPortal(window.location.pathname);
      if (portal) validatePortal(portal);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const portal = getProtectedPortal(window.location.pathname);
      if (portal) validatePortal(portal);
    };

    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      active = false;
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return null;
}
