/**
 * Portal deployment mode helper.
 *
 * Admin (/admin/login, /admin/*) and Beach Owner (/owner/login, /owner/*) portals
 * are accessible on all deployments (including Vercel and localhost).
 *
 * Access isolation is enforced strictly by authenticated role:
 * - Unauthenticated visitors (e.g. from the landing page) can open /admin/login and /owner/login.
 * - Logged-in regular users get 403 on /admin/*, /admin/login, /owner/*, /owner/login, and /staff/*
 *   without signing them out.
 * - Logged-in approved beach owners/managers can access /owner/*, and get 403 on /admin/* and /admin/login
 *   without signing them out.
 * - Only admins can access /admin/*.
 */
export function isPublicPortalDeployment(): boolean {
  return false;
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
