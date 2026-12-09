/**
 * Determines whether this deployment disables unauthenticated access to /admin/* and /owner/login.
 *
 * - Defaults to false ("all") everywhere (both Vercel and localhost):
 *   - Unauthenticated visitors (e.g. from the landing page) can open /admin/login and /owner/login to sign in.
 *   - Once signed in as a regular user, /admin/*, /admin/login, /owner/*, /owner/login, and /staff/*
 *     all redirect to /403 (while keeping the user session active).
 *   - Approved beach owners (role: beach_owner / beach_manager) can access /owner/*,
 *     but still get /403 on /admin/* and /admin/login.
 *   - Only admins can access /admin/*.
 * - Set PORTAL_MODE=user (or NEXT_PUBLIC_PORTAL_MODE=user) only if you explicitly want to block
 *   /admin/* and unauthenticated /owner/login even when logged out.
 */
export function isPublicPortalDeployment(): boolean {
  const explicitMode = (
    process.env.PORTAL_MODE ||
    process.env.NEXT_PUBLIC_PORTAL_MODE ||
    ''
  )
    .trim()
    .toLowerCase();

  return explicitMode === 'user';
}

export function normalizePortalPath(pathname: string): string {
  const trimmed = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return trimmed.toLowerCase();
}

export function isAdminPortalPagePath(pathname: string): boolean {
  const normalized = normalizePortalPath(pathname);
  return normalized === '/admin' || normalized.startsWith('/admin/');
}

export function isAdminPortalApiPath(pathname: string): boolean {
  const normalized = normalizePortalPath(pathname);
  return normalized === '/api/admin' || normalized.startsWith('/api/admin/');
}

export function isOwnerPortalPagePath(pathname: string): boolean {
  const normalized = normalizePortalPath(pathname);
  return (
    normalized === '/owner' ||
    normalized.startsWith('/owner/') ||
    normalized === '/staff' ||
    normalized.startsWith('/staff/')
  );
}

export function isOwnerPortalApiPath(pathname: string): boolean {
  const normalized = normalizePortalPath(pathname);
  return normalized === '/api/owner' || normalized.startsWith('/api/owner/');
}

export function isApprovedOwnerRole(role: unknown): boolean {
  return role === 'beach_owner' || role === 'beach_manager';
}
