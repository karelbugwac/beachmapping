import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';
import { resolveEffectiveAccountStatus } from '@/lib/utils/account-status';
import { resolveAccountDeletionState } from '@/lib/utils/account-deletion';
import {
  getClientRateLimitKey,
  peekRateLimit,
  recordRateLimitHit,
  clearRateLimit,
  getClientIp,
  isLocalOrLoopbackIp,
} from '@/lib/utils/rate-limit';
import { getSafeInternalRedirect } from '@/lib/utils/safe-redirect';
import {
  isAdminPortalPagePath,
  isApprovedOwnerRole,
  isOwnerPortalPagePath,
  isPublicPortalDeployment,
} from '@/lib/security/portal-mode';
import {
  DEVICE_COOKIE_NAME,
  extractSessionIdFromJwt,
  recordDeviceSession,
} from '@/lib/server/device-revocation';

const LOGIN_RATE_LIMIT = {
  maxRequests: 10,
  windowMs: 15 * 60 * 1000,
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error');
  const oauthErrorDescription = searchParams.get('error_description');
  const siteUrl = request.nextUrl.origin;

  const clientIp = getClientIp(request);
  const isLocal = isLocalOrLoopbackIp(clientIp);

  const ipKey = getClientRateLimitKey(request, 'user-login-ip');
  const ipCheck = isLocal ? { allowed: true, remaining: 10, resetInSeconds: 0, headers: {} } : peekRateLimit(ipKey, LOGIN_RATE_LIMIT);
  if (!ipCheck.allowed) {
    return NextResponse.redirect(`${siteUrl}/login?error=rate_limited&retryAfter=${ipCheck.resetInSeconds}`);
  }

  if (!code) {
    console.error('Google OAuth callback missing code:', {
      url: request.nextUrl.toString(),
      error: oauthError,
      description: oauthErrorDescription,
    });
    const hit = isLocal ? { allowed: true, remaining: 10, resetInSeconds: 0, headers: {} } : recordRateLimitHit(ipKey, LOGIN_RATE_LIMIT);
    await tryWriteSystemAuditEvent(createAdminClient(), {
      actorRole: 'user',
      action: 'failed_login',
      description: 'A Google sign-in attempt did not provide an authorization code.',
      module: 'authentication',
      result: 'failure',
    });
    if (!hit.allowed) {
      return NextResponse.redirect(`${siteUrl}/login?error=rate_limited&retryAfter=${hit.resetInSeconds}`);
    }
    const loginErrorUrl = new URL('/login', siteUrl);
    loginErrorUrl.searchParams.set('error', oauthError || 'no_auth_code');
    if (oauthErrorDescription) {
      loginErrorUrl.searchParams.set('error_description', oauthErrorDescription);
    }
    return NextResponse.redirect(loginErrorUrl);
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error('Supabase code exchange error:', error);
      await tryWriteSystemAuditEvent(createAdminClient(), {
        actorRole: 'user',
        action: 'failed_login',
        description: 'A Google sign-in attempt could not be completed.',
        module: 'authentication',
        result: 'failure',
      });
      const hit = recordRateLimitHit(ipKey, LOGIN_RATE_LIMIT);
      if (!hit.allowed) {
        return NextResponse.redirect(`${siteUrl}/login?error=rate_limited&retryAfter=${hit.resetInSeconds}`);
      }
      return NextResponse.redirect(`${siteUrl}/login?error=code_exchange_failed`);
    }

    const userEmail = data.user.email;
    const emailKey = userEmail ? getClientRateLimitKey(request, 'user-login', userEmail) : null;
    const emailCheck = emailKey ? peekRateLimit(emailKey, LOGIN_RATE_LIMIT) : null;

    if (emailCheck && !emailCheck.allowed) {
      await supabase.auth.signOut().catch(() => {});
      return NextResponse.redirect(`${siteUrl}/login?error=rate_limited&retryAfter=${emailCheck.resetInSeconds}`);
    }

    clearRateLimit(ipKey);
    if (emailKey) clearRateLimit(emailKey);

    // Clean up temporary OAuth code-verifier and state cookies to prevent header bloat
    let oauthRedirect: string | null = null;
    try {
      const cookieStore = await cookies();
      // Try to get redirect from cookies first (for server-initiated flows)
      oauthRedirect = cookieStore.get('dtb_oauth_redirect')?.value ?? null;
      const allCookies = cookieStore.getAll();
      for (const c of allCookies) {
        if (c.name.includes('code-verifier') || c.name.includes('oauth-state') || c.name === 'dtb_oauth_redirect') {
          cookieStore.delete(c.name);
        }
      }
    } catch {
    }

    // If no cookie redirect, check sessionStorage via a small client-side script
    // For now, we'll use a fallback - the client will handle the final redirect
    if (!oauthRedirect) {
      oauthRedirect = '/home'; // Default fallback
    }

    // Check if user exists in profiles table using admin client so missing DB functions do not block reads
    const adminSupabase = createAdminClient();
    const [{ data: profile, error: profileError }, { data: freshAuthData }] = await Promise.all([
      (adminSupabase.from('profiles') as any)
        .select('id, fullname, role, accountstatus, status, statusreason, suspensionreason, statusreasontype, suspendeduntil, suspensionendsat, statuschangedat, suspendedat, profileimageurl')
        .eq('id', data.user.id)
        .maybeSingle(),
      adminSupabase.auth.admin.getUserById(data.user.id),
    ]);

    // Check if account is deleted or disabled BEFORE allowing login
    const deletionState = resolveAccountDeletionState(profile, freshAuthData?.user || data.user);
    if (deletionState.isDeleted) {
      await supabase.auth.signOut().catch(() => {});
      try {
        const cookieStore = await cookies();
        for (const c of cookieStore.getAll()) {
          if (c.name.startsWith('sb-')) {
            cookieStore.delete(c.name);
          }
        }
      } catch {
        // Best-effort auth cookie cleanup
      }
      const purgeText = deletionState.purgeAfter
        ? new Date(deletionState.purgeAfter).toLocaleDateString()
        : null;
      const params = new URLSearchParams({
        error: 'account_disabled',
        reasontype: 'Account deleted',
        reason: purgeText
          ? `Your account was deleted and is scheduled for permanent removal on ${purgeText}. Contact an administrator if you need it restored.`
          : 'Your account has been deleted. Contact an administrator if you need it restored.',
      });
      return NextResponse.redirect(`${siteUrl}/login?${params.toString()}`);
    }

    const effective = resolveEffectiveAccountStatus(profile, freshAuthData?.user || data.user);
    if (effective.accountstatus === 'suspended') {
      await supabase.auth.signOut().catch(() => {});
      try {
        const cookieStore = await cookies();
        for (const c of cookieStore.getAll()) {
          if (c.name.startsWith('sb-')) {
            cookieStore.delete(c.name);
          }
        }
      } catch {
      }
      const params = new URLSearchParams({ error: 'account_disabled' });
      if (effective.statusreason) params.set('reason', effective.statusreason);
      if (effective.statusreasontype) params.set('reasontype', effective.statusreasontype);
      if (effective.suspendeduntil) params.set('suspendeduntil', effective.suspendeduntil);
      return NextResponse.redirect(`${siteUrl}/login?${params.toString()}`);
    }

    // If profile doesn't exist, create it (fallback in case trigger failed)
    if (!profile || profileError) {
      try {
        const { error: upsertError } = await (adminSupabase.from('profiles') as any).upsert({
          id: data.user.id,
          fullname: data.user.user_metadata?.name || data.user.user_metadata?.full_name || data.user.email?.split('@')[0] || 'User',
          email: data.user.email,
          profileimageurl: data.user.user_metadata?.avatar_url || data.user.user_metadata?.picture || null,
          role: 'user',
          updatedat: new Date().toISOString(),
        });

        if (upsertError) {
          console.error('Profile upsert error:', upsertError);
          // If profileimageurl column doesn't exist yet, try without it
          console.warn('Retrying without profileimageurl');
          const { error: retryError } = await (adminSupabase.from('profiles') as any).upsert({
            id: data.user.id,
            fullname: data.user.user_metadata?.name || data.user.user_metadata?.full_name || data.user.email?.split('@')[0] || 'User',
            email: data.user.email,
            role: 'user',
            updatedat: new Date().toISOString(),
          });

          if (retryError) {
            console.error('Retry upsert error:', retryError);
          }
        }
      } catch (err) {
        console.error('Profile creation exception:', err);
      }
    } else if (data.user.user_metadata?.avatar_url && !profile.profileimageurl) {
      try {
        await (adminSupabase.from('profiles') as any).update({
          profileimageurl: data.user.user_metadata.avatar_url,
          updatedat: new Date().toISOString(),
        }).eq('id', data.user.id);
      } catch (err) {
        console.warn('Profile image update failed:', err);
      }
    }

    try {
      const cookieStore = await cookies();
      const deviceId = cookieStore.get(DEVICE_COOKIE_NAME)?.value || null;
      const sessionId = extractSessionIdFromJwt(data.session?.access_token);
      if (deviceId) {
        await recordDeviceSession(adminSupabase, data.user.id, {
          deviceId,
          sessionId,
          clearLegacyRevocation: true,
        });
      }
    } catch {
      // Non-blocking device session sync
    }

    await tryWriteSystemAuditEvent(createAdminClient(), {
      actorId: data.user.id,
      actorName:
        profile?.fullname ||
        profile?.full_name ||
        data.user.user_metadata?.name ||
        data.user.user_metadata?.full_name ||
        data.user.email?.split('@')[0] ||
        'User',
      actorRole: profile?.role || 'user',
      action: 'user_login',
      description: 'User signed in successfully with Google.',
      module: 'authentication',
      result: 'success',
    });

    const publicDeployment = isPublicPortalDeployment();
    const resolvedRole = profile?.role || 'user';
    const defaultTarget = isApprovedOwnerRole(resolvedRole) ? '/owner/dashboard' : '/home';
    const rawTarget = getSafeInternalRedirect(oauthRedirect, defaultTarget);
    const isForbiddenTarget =
      (isAdminPortalPagePath(rawTarget) && (publicDeployment || resolvedRole !== 'admin')) ||
      (isOwnerPortalPagePath(rawTarget) &&
        !(isApprovedOwnerRole(resolvedRole) || (!publicDeployment && resolvedRole === 'admin')));
    const target = isForbiddenTarget ? defaultTarget : rawTarget;
    return NextResponse.redirect(`${siteUrl}${target}`);
  } catch (error) {
    console.error('Google OAuth callback error:', error);
    return NextResponse.redirect(`${siteUrl}/login?error=oauth_processing_error`);
  }
}
