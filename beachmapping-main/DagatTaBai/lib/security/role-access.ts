export type AppRole = 'user' | 'beach_owner' | 'beach_manager' | 'admin';
export type PortalRole = 'user' | 'owner' | 'admin';

export function resolveTrustedProfileRole(role: unknown): AppRole | null {
  if (role === 'user' || role === 'beach_owner' || role === 'beach_manager' || role === 'admin') {
    return role;
  }
  return null;
}

export function canAccessPortal(role: unknown, portal: PortalRole): boolean {
  if (portal === 'user') {
    return role === 'user' || role === 'beach_owner' || role === 'beach_manager' || role === 'admin';
  }
  if (portal === 'owner') {
    return role === 'beach_owner' || role === 'beach_manager' || role === 'admin';
  }
  return role === 'admin';
}

export function getProtectedPortal(pathname: string): Exclude<PortalRole, 'user'> | null {
  const normalizedPath = (
    pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  ).toLowerCase();

  if (normalizedPath === '/admin/login' || normalizedPath === '/owner/login') {
    return null;
  }
  if (normalizedPath === '/admin' || normalizedPath.startsWith('/admin/')) {
    return 'admin';
  }
  if (normalizedPath === '/owner' || normalizedPath.startsWith('/owner/')) {
    return 'owner';
  }
  return null;
}

export function matchesConfiguredAdminBootstrapPin(
  pin: string,
  configuredPin: string | undefined
): boolean {
  return Boolean(configuredPin && /^\d{6}$/.test(configuredPin) && pin === configuredPin);
}
