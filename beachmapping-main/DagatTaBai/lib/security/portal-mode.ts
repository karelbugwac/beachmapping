/**
 * Determines whether this deployment restricts access to user-facing pages only.
 *
 * - Set PORTAL_MODE=user (or NEXT_PUBLIC_PORTAL_MODE=user) to force user-only mode anywhere.
 * - Set PORTAL_MODE=all (or NEXT_PUBLIC_PORTAL_MODE=all) to enable admin/owner portals on Vercel.
 * - Defaults to user-only on Vercel deployments (VERCEL=1 / VERCEL_ENV) and all portals locally.
 */
export function isUserOnlyDeployment(): boolean {
  const explicitMode = (
    process.env.PORTAL_MODE ||
    process.env.NEXT_PUBLIC_PORTAL_MODE ||
    ''
  )
    .trim()
    .toLowerCase();

  if (explicitMode === 'all') return false;
  if (explicitMode === 'user') return true;

  return process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
}

export function isRestrictedPortalPagePath(pathname: string): boolean {
  const normalized = (pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname).toLowerCase();
  return (
    normalized === '/admin' ||
    normalized.startsWith('/admin/') ||
    normalized === '/owner' ||
    normalized.startsWith('/owner/') ||
    normalized === '/staff' ||
    normalized.startsWith('/staff/')
  );
}

export function isRestrictedPortalApiPath(pathname: string): boolean {
  const normalized = (pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname).toLowerCase();
  return (
    normalized === '/api/admin' ||
    normalized.startsWith('/api/admin/') ||
    normalized === '/api/owner' ||
    normalized.startsWith('/api/owner/') ||
    normalized === '/api/auth/pin-login'
  );
}
