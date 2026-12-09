import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isSuspensionActive } from '@/lib/utils/account-status';
import { resolveAccountDeletionState } from '@/lib/utils/account-deletion';
import { canAccessPortal, getProtectedPortal } from '@/lib/security/role-access';
import {
  isAdminPortalApiPath,
  isAdminPortalPagePath,
  isApprovedOwnerRole,
  isOwnerPortalApiPath,
  isPublicPortalDeployment,
} from '@/lib/security/portal-mode';
import {
  DEVICE_COOKIE_NAME,
  extractSessionIdFromJwt,
  extractSessionIssuedAtFromJwt,
  isCurrentSessionRevoked,
} from '@/lib/server/device-revocation';

export async function proxy(request: NextRequest) {
  const rawPathname = request.nextUrl.pathname;
  const pathname = rawPathname.length > 1 && rawPathname.endsWith('/')
    ? rawPathname.slice(0, -1)
    : rawPathname;
  const lowerPathname = pathname.toLowerCase();
  const publicDeployment = isPublicPortalDeployment();
  const setPrivateHeaders = (target: NextResponse) => {
    target.headers.set('Cache-Control', 'private, no-store, max-age=0, must-revalidate');
    target.headers.set('Pragma', 'no-cache');
    target.headers.set('Expires', '0');
    return target;
  };

  if (publicDeployment) {
    if (isAdminPortalPagePath(lowerPathname)) {
      return setPrivateHeaders(NextResponse.redirect(new URL('/403', request.url)));
    }
    if (isAdminPortalApiPath(lowerPathname) || lowerPathname === '/api/auth/pin-login') {
      return setPrivateHeaders(
        NextResponse.json({ error: 'You do not have permission to access this resource.' }, { status: 403 })
      );
    }
  }

  const isAdminLogin = lowerPathname === '/admin/login';
  const isOwnerLogin = lowerPathname === '/owner/login';
  const isOwnerRoot = lowerPathname === '/owner';
  const isStaffRoute = lowerPathname === '/staff' || lowerPathname.startsWith('/staff/');
  const protectedPortal = getProtectedPortal(lowerPathname);
  const isAdminRoute = protectedPortal === 'admin';
  const isOwnerRoute = protectedPortal === 'owner';
  const isProfileRoute = lowerPathname === '/profile' || lowerPathname.startsWith('/profile/');
  const isApplicationStatusRoute = lowerPathname === '/apply/status' || lowerPathname.startsWith('/apply/status/');
  const isNotificationsPage = lowerPathname === '/notifications' || lowerPathname.startsWith('/notifications/');
  const isApiRoute = lowerPathname.startsWith('/api/');
  const isAdminApiRoute = isAdminPortalApiPath(lowerPathname);
  const isOwnerApiRoute = isOwnerPortalApiPath(lowerPathname);
  const isProtectedApiRoute = isAdminApiRoute || isOwnerApiRoute ||
    lowerPathname === '/api/profile' || lowerPathname.startsWith('/api/profile/') ||
    lowerPathname === '/api/notifications' || lowerPathname.startsWith('/api/notifications/') ||
    lowerPathname === '/api/assistant/history' ||
    lowerPathname === '/api/auth/profile' || lowerPathname === '/api/auth/track-device';
  const isAdminApplicationsRequest = lowerPathname === '/api/applications' && request.method === 'GET';
  const isSuspendedPage = lowerPathname === '/suspended';
  if (isAdminApiRoute && ['POST', 'PATCH', 'DELETE'].includes(request.method)) {
    const allowedOrigins = new Set<string>([request.nextUrl.origin]);
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || request.headers.get('host')?.trim();
    if (host) {
      const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
      const proto = forwardedProto || request.nextUrl.protocol.replace(':', '') || 'https';
      try {
        allowedOrigins.add(new URL(`${proto}://${host}`).origin);
      } catch {
        // Ignore malformed host header
      }
    }
    const configuredOrigin = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
    if (configuredOrigin) {
      try {
        allowedOrigins.add(new URL(configuredOrigin).origin);
      } catch {
        // Ignore malformed configured site URL
      }
    }
    const requestOrigin = request.headers.get('origin');
    if (!requestOrigin || !allowedOrigins.has(requestOrigin)) {
      return NextResponse.json({ error: "You don't have permission to do that." }, { status: 403 });
    }
    if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      return NextResponse.json({ error: "You don't have permission to do that." }, { status: 415 });
    }
  }
  const suspensionExemptApiRoutes = new Set([
    '/api/auth/session',
    '/api/auth/login',
    '/api/auth/pin-login',
    '/api/auth/register',
    '/api/auth/logout',
    '/api/auth/google',
    '/api/auth/callback/google',
  ]);
  const checkSuspension = !isAdminRoute &&
    !isAdminLogin &&
    !isOwnerLogin &&
    !isSuspendedPage &&
    lowerPathname !== '/login' &&
    lowerPathname !== '/register' &&
    !isAdminApiRoute &&
    !isAdminApplicationsRequest &&
    !suspensionExemptApiRoutes.has(lowerPathname);

  if (!isAdminRoute && !isOwnerRoute && !isAdminLogin && !isOwnerLogin && !isStaffRoute &&
    !isProfileRoute && !isApplicationStatusRoute && !isNotificationsPage &&
    !checkSuspension && !isProtectedApiRoute) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-project.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key',
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const { data, error } = await supabase.auth.getUser();
  const deadSession = Boolean(error) && (
    (error as { code?: string })?.code === 'refresh_token_not_found' ||
    /refresh token/i.test((error as { message?: string })?.message || '')
  );
  const clearAuthCookies = (res: NextResponse) => {
    if (!deadSession) return res;
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith('sb-')) res.cookies.delete(cookie.name);
    }
    return res;
  };
  if (error || !data.user) {
    if (publicDeployment && (isOwnerLogin || isOwnerRoute || isStaffRoute)) {
      return clearAuthCookies(setPrivateHeaders(NextResponse.redirect(new URL('/403', request.url))));
    }
    if (isAdminLogin || isOwnerLogin || isStaffRoute) {
      return clearAuthCookies(NextResponse.next());
    }
    if (isProtectedApiRoute) {
      return clearAuthCookies(setPrivateHeaders(NextResponse.json({ error: 'Authentication required.' }, { status: 401 })));
    }
    if (isApiRoute || (!isAdminRoute && !isOwnerRoute && !isProfileRoute && !isApplicationStatusRoute && !isNotificationsPage)) {
      return clearAuthCookies(NextResponse.next());
    }
    if (isAdminRoute) {
      const loginUrl = new URL('/admin/login', request.url);
      loginUrl.searchParams.set('redirect', `${pathname}${request.nextUrl.search}`);
      return clearAuthCookies(setPrivateHeaders(NextResponse.redirect(loginUrl)));
    }
    const loginUrl = new URL(isOwnerRoute ? '/owner/login' : '/login', request.url);
    loginUrl.searchParams.set('redirect', `${pathname}${request.nextUrl.search}`);
    return clearAuthCookies(setPrivateHeaders(NextResponse.redirect(loginUrl)));
  }

  let profileStatus: {
    role?: string;
    pinresetrequired?: boolean;
    accountstatus?: string;
    statusreason?: string | null;
    statusreasontype?: string | null;
    suspendeduntil?: string | null;
    statuschangedat?: string | null;
    status?: string;
    suspensionreason?: string | null;
    suspendedat?: string | null;
    suspensionendsat?: string | null;
  } | null = null;
  let adminAuthUser: { app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> } | null = null;
  if (checkSuspension || isOwnerRoute || isAdminRoute || isOwnerLogin || isAdminLogin || isStaffRoute ||
    isOwnerApiRoute || isAdminApiRoute || isApplicationStatusRoute || isNotificationsPage) {
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const queryClient = serviceRoleKey
      ? createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder-project.supabase.co',
        serviceRoleKey,
        { cookies: { getAll: () => [], setAll: () => { } } }
      )
      : supabase;
    if (serviceRoleKey) {
      try {
        const { data: freshAuth } = await queryClient.auth.admin.getUserById(data.user.id);
        if (freshAuth?.user) adminAuthUser = freshAuth.user as any;
      } catch {
        // Fallback to session user
      }
    }
    const profileColumnSets = [
      'role, accountstatus, statusreason, statusreasontype, suspendeduntil, statuschangedat, pinresetrequired, status, suspensionreason, suspendedat, suspensionendsat',
      'role, accountstatus, statusreason, suspendeduntil, pinresetrequired, status, suspensionreason, suspendedat, suspensionendsat',
      'role, status, suspensionreason, suspendedat, suspensionendsat',
      'role',
    ] as const;
    let profileError: { code?: string } | null = null;
    for (const columns of profileColumnSets) {
      const result = await (queryClient.from('profiles') as any)
        .select(columns)
        .eq('id', data.user.id)
        .maybeSingle();
      if (!result.error) {
        profileStatus = result.data;
        profileError = null;
        break;
      }
      profileError = result.error;
      if (result.error.code !== '42703' && result.error.code !== 'PGRST204') break;
    }
    if (profileError && (
      isApiRoute ||
      isOwnerRoute ||
      isAdminRoute ||
      isOwnerLogin ||
      isAdminLogin ||
      isProfileRoute ||
      isApplicationStatusRoute ||
      isNotificationsPage
    )) {
      return setPrivateHeaders(NextResponse.json({ error: 'Could not verify account permissions.' }, { status: 503 }));
    }
  }

  const metadata = ((adminAuthUser?.user_metadata || data.user.user_metadata) || {}) as Record<string, unknown>;
  const appMetadata = ((adminAuthUser?.app_metadata || data.user.app_metadata) || {}) as Record<string, unknown>;

  const currentDeviceId = request.cookies.get(DEVICE_COOKIE_NAME)?.value || null;
  const { data: sessionData } = await supabase.auth.getSession();
  const currentSessionId = extractSessionIdFromJwt(sessionData?.session?.access_token);
  const currentSessionIssuedAt = extractSessionIssuedAtFromJwt(sessionData?.session?.access_token);
  if (isCurrentSessionRevoked(adminAuthUser || data.user, { sessionId: currentSessionId, deviceId: currentDeviceId, sessionIssuedAt: currentSessionIssuedAt })) {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => { });
    const clearCookiesOn = (res: NextResponse) => {
      for (const cookie of request.cookies.getAll()) {
        if (cookie.name.startsWith('sb-')) {
          res.cookies.delete(cookie.name);
        }
      }
      return setPrivateHeaders(res);
    };
    if (isApiRoute) {
      return clearCookiesOn(
        NextResponse.json(
          { error: 'This device has been signed out.', code: 'DEVICE_SIGNED_OUT' },
          { status: 401 }
        )
      );
    }
    const requiresLogin =
      isAdminRoute ||
      isOwnerRoute ||
      isProfileRoute ||
      isApplicationStatusRoute ||
      isNotificationsPage ||
      pathname === '/home';
    if (requiresLogin) {
      const targetLoginPath = isAdminRoute
        ? (publicDeployment ? '/403' : '/admin/login')
        : isOwnerRoute
          ? (publicDeployment ? '/login' : '/owner/login')
          : '/login';
      const loginUrl = new URL(targetLoginPath, request.url);
      if (targetLoginPath === '/login') {
        loginUrl.searchParams.set('error', 'device_signed_out');
      }
      return clearCookiesOn(NextResponse.redirect(loginUrl));
    }
    return clearCookiesOn(response);
  }
  const profileChangedAt = profileStatus?.statuschangedat || profileStatus?.suspendedat || null;
  const appChangedAt = typeof appMetadata.statuschangedat === 'string' ? appMetadata.statuschangedat : null;
  const useAppMeta = Boolean(
    appMetadata.accountstatus &&
    (!profileChangedAt || (appChangedAt && Date.parse(appChangedAt) >= Date.parse(profileChangedAt)))
  );
  const rawAccountStatus = useAppMeta
    ? appMetadata.accountstatus
    : profileStatus?.accountstatus || profileStatus?.status || appMetadata.accountstatus || appMetadata.status || metadata.status || 'active';
  const deletionState = resolveAccountDeletionState(profileStatus as any, adminAuthUser || data.user);
  const accountStatus = deletionState.isDeleted || rawAccountStatus === 'suspended' ? 'suspended' : 'active';
  const suspendedUntil = deletionState.isDeleted
    ? null
    : useAppMeta
      ? (typeof appMetadata.suspendeduntil === 'string' ? appMetadata.suspendeduntil : null)
      : profileStatus?.suspendeduntil ||
      profileStatus?.suspensionendsat ||
      (typeof appMetadata.suspendeduntil === 'string' ? appMetadata.suspendeduntil : null) ||
      (typeof metadata.suspensionendsat === 'string' ? metadata.suspensionendsat : null);
  if (checkSuspension && (deletionState.isDeleted || isSuspensionActive(accountStatus, suspendedUntil))) {
    const resolvedReason = deletionState.isDeleted
      ? deletionState.deleteReason ||
      (deletionState.purgeAfter
        ? `Your account was deleted and is scheduled for permanent removal on ${new Date(deletionState.purgeAfter).toLocaleDateString()}.`
        : 'Your account has been deleted.')
      : (useAppMeta && typeof appMetadata.statusreason === 'string' ? appMetadata.statusreason : null) ||
      profileStatus?.statusreason ||
      profileStatus?.suspensionreason ||
      (typeof appMetadata.statusreason === 'string' ? appMetadata.statusreason : null) ||
      (typeof metadata.statusreason === 'string' ? metadata.statusreason : null) ||
      null;
    const resolvedReasonType = deletionState.isDeleted
      ? 'Account deleted'
      : (useAppMeta && typeof appMetadata.statusreasontype === 'string' ? appMetadata.statusreasontype : null) ||
      profileStatus?.statusreasontype ||
      (typeof appMetadata.statusreasontype === 'string' ? appMetadata.statusreasontype : null) ||
      null;
    if (isApiRoute) {
      return NextResponse.json({
        code: 'ACCOUNT_SUSPENDED',
        reason: resolvedReason,
        reasontype: resolvedReasonType,
        suspendeduntil: suspendedUntil,
      }, {
        status: 403,
        headers: { 'Cache-Control': 'private, no-store, max-age=0' },
      });
    }
    const targetLoginPath =
      !publicDeployment && (isOwnerRoute || profileStatus?.role === 'beach_owner' || profileStatus?.role === 'beach_manager')
        ? '/owner/login'
        : '/login';
    const loginRedirectUrl = new URL(targetLoginPath, request.url);
    loginRedirectUrl.searchParams.set('error', 'account_disabled');
    if (resolvedReason) loginRedirectUrl.searchParams.set('reason', resolvedReason);
    if (resolvedReasonType) loginRedirectUrl.searchParams.set('reasontype', resolvedReasonType);
    if (suspendedUntil) loginRedirectUrl.searchParams.set('suspendeduntil', suspendedUntil);
    const redirectResponse = NextResponse.redirect(loginRedirectUrl);
    for (const cookie of request.cookies.getAll()) {
      if (cookie.name.startsWith('sb-')) {
        redirectResponse.cookies.delete(cookie.name);
      }
    }
    return setPrivateHeaders(redirectResponse);
  }

  const isOwnerProfile = isApprovedOwnerRole(profileStatus?.role);
  const canAccessOwnerOnThisDeployment = publicDeployment
    ? isOwnerProfile
    : canAccessPortal(profileStatus?.role, 'owner');

  if (isAdminLogin) {
    if (!canAccessPortal(profileStatus?.role, 'admin')) {
      return setPrivateHeaders(NextResponse.redirect(new URL('/403', request.url)));
    }
    return setPrivateHeaders(NextResponse.redirect(new URL('/admin/dashboard', request.url)));
  }

  if (isOwnerLogin || isStaffRoute) {
    if (!canAccessOwnerOnThisDeployment) {
      return setPrivateHeaders(NextResponse.redirect(new URL('/403', request.url)));
    }
    const targetPath = profileStatus?.pinresetrequired ? '/owner/reset-pin' : '/owner/dashboard';
    return setPrivateHeaders(NextResponse.redirect(new URL(targetPath, request.url)));
  }

  if (isOwnerProfile && profileStatus?.pinresetrequired) {
    if (isApiRoute && lowerPathname !== '/api/owner/reset-pin') {
      return NextResponse.json({ error: 'Please create a new PIN to continue.' }, {
        status: 403,
        headers: { 'Cache-Control': 'private, no-store, max-age=0' },
      });
    }
    if (isOwnerRoute && lowerPathname !== '/owner/reset-pin') {
      return setPrivateHeaders(NextResponse.redirect(new URL('/owner/reset-pin', request.url)));
    }
  }

  if (isAdminRoute) {
    if (!canAccessPortal(profileStatus?.role, 'admin')) {
      return setPrivateHeaders(NextResponse.redirect(new URL('/403', request.url)));
    }
    return setPrivateHeaders(response);
  }

  if (isOwnerRoute) {
    if (!canAccessOwnerOnThisDeployment) {
      return setPrivateHeaders(NextResponse.redirect(new URL('/403', request.url)));
    }
    if (isOwnerRoot) {
      const targetPath = profileStatus?.pinresetrequired ? '/owner/reset-pin' : '/owner/dashboard';
      return setPrivateHeaders(NextResponse.redirect(new URL(targetPath, request.url)));
    }
  }

  if (isAdminApiRoute && !canAccessPortal(profileStatus?.role, 'admin')) {
    return setPrivateHeaders(NextResponse.json({ error: 'You do not have permission to access this resource.' }, { status: 403 }));
  }
  if (isOwnerApiRoute && !canAccessOwnerOnThisDeployment) {
    return setPrivateHeaders(NextResponse.json({ error: 'You do not have permission to access this resource.' }, { status: 403 }));
  }

  if (isOwnerRoute || isProfileRoute || isProtectedApiRoute || isApplicationStatusRoute || isNotificationsPage) {
    return setPrivateHeaders(response);
  }
  return response;
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    '/api/admin/:path*',
    '/api/owner/:path*',
    '/api/profile/:path*',
    '/api/notifications/:path*',
    '/api/assistant/history',
    '/api/auth/profile',
    '/api/auth/track-device',
    '/api/auth/pin-login',
  ],
};