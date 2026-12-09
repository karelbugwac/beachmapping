/**
 * Determines whether this deployment restricts direct portal entry to the user side.
 *
 * - Defaults to true ("user") on Vercel deployments (VERCEL=1 or VERCEL_ENV set):
 *   - Admin portal (/admin, /admin/login, /admin/*, /api/admin/*) is strictly blocked (403).
 *   - Owner/staff portal routes (/owner/login, /owner/*, /staff/*) are blocked (403) for
 *     unauthenticated visitors and regular users, EXCEPT authenticated approved beach owners
 *     (role: beach_owner / beach_manager), who may access the Beach Owner Portal.
 * - Defaults to false ("all") locally so all portals can be accessed directly in development.
 * - Set PORTAL_MODE=all only on a dedicated Admin deployment; set PORTAL_MODE=user to force
 *   the Vercel restriction locally.
 */
export function isPublicPortalDeployment(): boolean {
  const explicitMode = (
    process.env.PORTAL_MODE ||
    process.env.NEXT_PUBLIC_PORTAL_MODE ||
    ''
  )
    .trim()
    .toLowerCase();

  if (explicitMode === 'all') return false;
  if (explicitMode === 'user') return true;

  return (
    process.env.VERCEL === '1' ||
    Boolean(process.env.VERCEL_ENV) ||
    process.env.NEXT_PUBLIC_VERCEL === '1' ||
    Boolean(process.env.NEXT_PUBLIC_VERCEL_ENV)
  );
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
