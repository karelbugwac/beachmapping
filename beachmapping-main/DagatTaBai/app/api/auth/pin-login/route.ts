import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { hashPin } from '@/lib/services/pin';
import { isAccountStatus, isSuspensionActive, resolveEffectiveAccountStatus } from '@/lib/utils/account-status';
import { resolveAccountDeletionState } from '@/lib/utils/account-deletion';
import { persistExpiredSuspension } from '@/lib/server/accountstatus';
import { ADMIN_MESSAGES } from '@/lib/validation/admin-messages';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';
import { matchesConfiguredAdminBootstrapPin, canAccessPortal } from '@/lib/security/role-access';
import { isPublicPortalDeployment } from '@/lib/security/portal-mode';
import { getCurrentSession } from '@/lib/db/auth';

export async function POST(request: Request) {
  if (isPublicPortalDeployment()) {
    return NextResponse.json(
      { error: 'You do not have permission to access this resource.' },
      { status: 403 }
    );
  }
  try {
    const body = await request.json();
    const { username, pin, portal } = body;

    // Prevent already-authenticated lower-privilege sessions (e.g. regular users or owners)
    // from calling pin-login to switch into an unauthorized portal.
    const existingSession = await getCurrentSession();
    if (existingSession) {
      const targetPortal = portal === 'admin' ? 'admin' : 'owner';
      if (!canAccessPortal(existingSession.role, targetPortal)) {
        return NextResponse.json(
          { error: 'You do not have permission to access this portal.' },
          { status: 403 }
        );
      }
    }

    if (!pin || typeof pin !== 'string' || !/^\d{6}$/.test(pin.trim())) {
      return NextResponse.json(
        { error: 'Please enter a valid 6-digit numeric PIN.' },
        { status: 400 }
      );
    }

    const cleanPin = pin.trim();
    const pinHash = hashPin(cleanPin);
    const normalizedUsername = typeof username === 'string' ? username.trim() : '';
    const adminSupabase = createAdminClient();
    const recordPinAttempt = (success: boolean, actor?: { id: string; name: string; role: string }) =>
      tryWriteSystemAuditEvent(adminSupabase, {
        actorId: success ? actor?.id : null,
        actorName: success ? actor?.name : null,
        actorRole: success ? actor?.role : portal === 'admin' ? 'admin' : 'beach_owner',
        action: success ? 'user_login' : 'failed_login',
        description: success
          ? 'User signed in successfully with a PIN.'
          : 'A PIN sign-in attempt failed.',
        module: 'authentication',
        result: success ? 'success' : 'failure',
      });

    // 1. Municipal admin login (/admin/login)
    if (portal === 'admin') {
      // The admin username is fixed in the UI and should align with the stored profile.
      if (normalizedUsername && normalizedUsername !== 'Administrator') {
        await recordPinAttempt(false);
        return NextResponse.json(
          { error: 'Invalid username. Please use "Administrator".' },
          { status: 401 }
        );
      }

      // Whitelist of allowed admin emails - only these 3 users can access admin portal
      const allowedAdminEmails = process.env.ADMIN_ALLOWED_EMAILS?.split(',').map(e => e.trim().toLowerCase()) || [
        'official.dagattabai@gmail.com',
        'admin@dagattabai.ph'
      ];

      const adminEmail = 'official.dagattabai@gmail.com';
      const previousAdminEmail = 'admin@dagattabai.ph';

      const [emailLookup, nameLookup] = await Promise.all([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (adminSupabase.from('profiles') as any)
          .select('id, email, fullname, role, pin')
          .in('email', [adminEmail, previousAdminEmail]),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (adminSupabase.from('profiles') as any)
          .select('id, email, fullname, role, pin')
          .in('fullname', ['Administrator', 'administrator'])
          .eq('role', 'admin'),
      ]);

      let emailData = emailLookup.data || [];
      let nameData = nameLookup.data || [];

      if (emailLookup.error || nameLookup.error) {
        const err = emailLookup.error || nameLookup.error;
        if (err?.code === '42703' || err?.code === 'PGRST204') {
          const [legacyEmail, legacyName] = await Promise.all([
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (adminSupabase.from('profiles') as any)
              .select('id, email, full_name, role, pin')
              .in('email', [adminEmail, previousAdminEmail]),
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (adminSupabase.from('profiles') as any)
              .select('id, email, full_name, role, pin')
              .in('full_name', ['Administrator', 'administrator'])
              .eq('role', 'admin'),
          ]);
          if (legacyEmail.error || legacyName.error) {
            throw legacyEmail.error || legacyName.error;
          }
          emailData = (legacyEmail.data || []).map((p: any) => ({ ...p, fullname: p.full_name }));
          nameData = (legacyName.data || []).map((p: any) => ({ ...p, fullname: p.full_name }));
        } else {
          throw new Error('Unable to verify the administrator profile.');
        }
      }

      const matchedProfiles = Array.from(
        new Map(
          [...emailData, ...nameData].map((profile) => [profile.id, profile])
        ).values()
      );
      let adminProfile =
        matchedProfiles.find((profile: { email?: string }) => (profile.email || '').toLowerCase() === adminEmail) ||
        matchedProfiles.find((profile: { role?: string }) => profile.role === 'admin') ||
        matchedProfiles[0] ||
        null;
      if (adminProfile && adminProfile.role !== 'admin') {
        await recordPinAttempt(false);
        return NextResponse.json(
          { error: 'Access denied. This account does not have the administrator role.' },
          { status: 403 }
        );
      }
      const initialAdminPin = process.env.ADMIN_INITIAL_PIN;

      // Ensure auth user exists and has correct password
      let authUser = null;
      const { data: existingUsers, error: listUsersError } = await adminSupabase.auth.admin.listUsers();
      if (listUsersError) throw listUsersError;
      authUser = existingUsers?.users?.find(
        (user) => [adminEmail, previousAdminEmail].includes(user.email?.toLowerCase() || '')
      );

      if (!adminProfile || !adminProfile.id) {
        if (!matchesConfiguredAdminBootstrapPin(cleanPin, initialAdminPin)) {
          await recordPinAttempt(false);
          if (!initialAdminPin || !/^\d{6}$/.test(initialAdminPin)) {
            return NextResponse.json(
              { error: 'Administrator PIN bootstrap is not configured. Set ADMIN_INITIAL_PIN to a six-digit PIN.' },
              { status: 503 }
            );
          }
          return NextResponse.json({ error: 'Invalid 6-digit Admin PIN. Access denied.' }, { status: 401 });
        }

        if (authUser) {
          adminProfile = {
            id: authUser.id,
            email: adminEmail,
            fullname: 'Administrator',
            role: 'admin',
            pin: pinHash,
          };
        } else {
          const { data: authData, error: authError } = await adminSupabase.auth.admin.createUser({
            email: adminEmail,
            password: `AdminPin_${cleanPin}!`,
            email_confirm: true,
            user_metadata: { name: 'Administrator', role: 'admin' },
          });

          if (authError || !authData?.user) {
            throw new Error(authError?.message || 'Failed to initialize admin account.');
          }

          adminProfile = {
            id: authData.user.id,
            email: adminEmail,
            fullname: 'Administrator',
            role: 'admin',
            pin: pinHash,
          };
        }

        const { error: profileUpsertError } = await (adminSupabase.from('profiles') as any).upsert({
          id: adminProfile.id,
          fullname: 'Administrator',
          email: adminEmail,
          role: 'admin',
          pin: pinHash,
          updatedat: new Date().toISOString(),
        });
        if (profileUpsertError) throw profileUpsertError;
      }

      const storedPin = adminProfile.pin || '';
      const email = adminProfile.email || adminEmail;

      // Verify the admin email is in the allowed whitelist
      if (!allowedAdminEmails.includes(email.toLowerCase())) {
        await recordPinAttempt(false);
        return NextResponse.json(
          { error: 'Access denied. Your email is not authorized for admin access.' },
          { status: 403 }
        );
      }

      if (!storedPin || (storedPin !== pinHash && storedPin !== cleanPin)) {
        await recordPinAttempt(false);
        return NextResponse.json(
          { error: 'Invalid 6-digit Admin PIN. Access denied.' },
          { status: 401 }
        );
      }

      // Sync legacy plaintext PINs and canonical admin identity before issuing a session.
      if (storedPin !== pinHash || adminProfile.role !== 'admin' || (adminProfile.email || '').toLowerCase() !== adminEmail) {
        const { error: profileSyncError } = await (adminSupabase.from('profiles') as any)
          .update({
            email: adminEmail,
            role: 'admin',
            fullname: 'Administrator',
            pin: pinHash,
            updatedat: new Date().toISOString(),
          })
          .eq('id', adminProfile.id);
        if (profileSyncError) throw profileSyncError;
      }

      // Establish session using server client (and return session tokens so the browser client can also sync its session)
      const supabase = await createServerSupabaseClient();

      for (let attempt = 0; attempt < 2; attempt++) {
        const { data: linkData, error: linkError } = await adminSupabase.auth.admin.generateLink({
          type: 'magiclink',
          email,
        });

        if (!linkError && linkData?.properties?.hashed_token) {
          const { data: otpData, error: otpError } = await supabase.auth.verifyOtp({
            token_hash: linkData.properties.hashed_token,
            type: 'magiclink',
          });

          if (!otpError && otpData?.session && otpData.user?.id === adminProfile.id) {
            await recordPinAttempt(true, {
              id: adminProfile.id,
              name: adminProfile.fullname || 'Administrator',
              role: 'admin',
            });
            return NextResponse.json({
              success: true,
              email,
              role: 'admin',
              accessToken: otpData.session.access_token,
              refreshToken: otpData.session.refresh_token,
              redirect: '/admin/dashboard',
            });
          }
        }
      }

      // Fallback to password sign-in if magiclink generation was unavailable
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: cleanPin,
      });

      if (signInError || !signInData.session || signInData.user?.id !== adminProfile.id) {
        console.error('Supabase sign in error:', signInError);
        await recordPinAttempt(false);
        return NextResponse.json(
          { error: 'Failed to establish admin session. Please try again.' },
          { status: 500 }
        );
      }

      await recordPinAttempt(true, {
        id: adminProfile.id,
        name: adminProfile.fullname || 'Administrator',
        role: 'admin',
      });
      return NextResponse.json({
        success: true,
        email,
        role: 'admin',
        accessToken: signInData.session.access_token,
        refreshToken: signInData.session.refresh_token,
        redirect: '/admin/dashboard',
      });
    }

    // 2. Beach owner and resort staff login (/owner/login)
    if (portal === 'owner') {
      const ownerEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!ownerEmail || !/^\S+@\S+\.\S+$/.test(ownerEmail)) {
        await recordPinAttempt(false);
        return NextResponse.json({ error: 'Enter the email address used in your owner application.' }, { status: 400 });
      }

      const ownerProfileColumnSets = [
        'id, email, fullname, role, pin, accountstatus, statusreason, statusreasontype, suspendeduntil, statuschangedat, pinresetrequired, status, suspensionreason, suspendedat, suspensionendsat',
        'id, email, fullname, role, pin, status, suspensionreason, suspendedat, suspensionendsat',
        'id, email, fullname, role, pin',
      ] as const;
      let ownerProfile: {
        id: string;
        email: string | null;
        fullname: string | null;
        role: string;
        pin: string | null;
        accountstatus?: string | null;
        statusreason?: string | null;
        statusreasontype?: string | null;
        suspendeduntil?: string | null;
        pinresetrequired?: boolean;
        status?: string | null;
        suspensionreason?: string | null;
        suspendedat?: string | null;
        suspensionendsat?: string | null;
      } | null = null;
      let ownerLookupError: { code?: string } | null = null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const profiles = adminSupabase.from('profiles') as any;
      for (const columns of ownerProfileColumnSets) {
        const result = await profiles
          .select(columns)
          .in('role', ['beach_owner', 'beach_manager'])
          .eq('email', ownerEmail)
          .maybeSingle();
        ownerProfile = result.data;
        ownerLookupError = result.error;
        if (!ownerLookupError) break;
        if (ownerLookupError.code !== '42703' && ownerLookupError.code !== 'PGRST204') break;
      }
      if (ownerLookupError) throw ownerLookupError;

      if (!ownerProfile) {
        await recordPinAttempt(false);
        return NextResponse.json(
          { error: 'Invalid 6-digit PIN. Please check the PIN sent to your email.' },
          { status: 401 }
        );
      }

      const { data: authUser } = await adminSupabase.auth.admin.getUserById(ownerProfile.id);
      const ownerDeletionState = resolveAccountDeletionState(ownerProfile as any, authUser?.user);
      if (ownerDeletionState.isDeleted) {
        await recordPinAttempt(false, {
          id: ownerProfile.id,
          name: ownerProfile.fullname || ownerProfile.email || 'Beach Owner',
          role: ownerProfile.role,
        });
        const sessionClient = await createServerSupabaseClient();
        await sessionClient.auth.signOut();
        const purgeText = ownerDeletionState.purgeAfter
          ? new Date(ownerDeletionState.purgeAfter).toLocaleDateString()
          : null;
        const deletedReason = purgeText
          ? `This beach owner account was deleted and is scheduled for permanent removal on ${purgeText}. Contact an administrator to restore it.`
          : 'This beach owner account has been deleted. Contact an administrator to restore it.';
        return NextResponse.json({
          error: deletedReason,
          code: 'ACCOUNT_SUSPENDED',
          reasontype: 'Account deleted',
          reason: ownerDeletionState.deleteReason || deletedReason,
          suspendeduntil: null,
        }, { status: 403 });
      }

      const effectiveOwnerStatus = resolveEffectiveAccountStatus(ownerProfile, authUser?.user);
      const wasSuspended = ownerProfile.accountstatus === 'suspended' || authUser?.user?.app_metadata?.accountstatus === 'suspended';
      if (wasSuspended && effectiveOwnerStatus.accountstatus === 'active') {
        await persistExpiredSuspension(adminSupabase, ownerProfile.id).catch(() => { });
        ownerProfile.accountstatus = 'active';
      } else if (effectiveOwnerStatus.accountstatus === 'suspended') {
        await recordPinAttempt(false, {
          id: ownerProfile.id,
          name: ownerProfile.fullname || ownerProfile.email || 'Beach Owner',
          role: ownerProfile.role,
        });
        const sessionClient = await createServerSupabaseClient();
        await sessionClient.auth.signOut();
        return NextResponse.json({
          error: ADMIN_MESSAGES.suspended,
          code: 'ACCOUNT_SUSPENDED',
          reasontype: effectiveOwnerStatus.statusreasontype,
          reason: effectiveOwnerStatus.statusreason,
          suspendeduntil: effectiveOwnerStatus.suspendeduntil,
        }, { status: 403 });
      }

      const email = authUser?.user?.email || ownerProfile.email;

      if (!email) {
        await recordPinAttempt(false, {
          id: ownerProfile.id,
          name: ownerProfile.fullname || 'Beach Owner',
          role: ownerProfile.role,
        });
        return NextResponse.json(
          { error: 'Owner account not found. Please contact support.' },
          { status: 404 }
        );
      }

      if (ownerProfile.pinresetrequired) {
        const sessionClient = await createServerSupabaseClient();
        const { data: passwordData, error: passwordError } = await sessionClient.auth.signInWithPassword({
          email,
          password: cleanPin,
        });
        if (passwordError || !passwordData.session || passwordData.user?.id !== ownerProfile.id) {
          await recordPinAttempt(false);
          return NextResponse.json(
            { error: 'Invalid 6-digit PIN. Please check the PIN sent to your email.' },
            { status: 401 }
          );
        }
        await recordPinAttempt(true, {
          id: ownerProfile.id,
          name: ownerProfile.fullname || email,
          role: ownerProfile.role,
        });
        return NextResponse.json({
          success: true,
          email,
          role: ownerProfile.role,
          accessToken: passwordData.session.access_token,
          refreshToken: passwordData.session.refresh_token,
          resetPinRequired: true,
          redirect: '/owner/reset-pin',
        });
      }

      if (ownerProfile.pin !== pinHash && ownerProfile.pin !== cleanPin) {
        await recordPinAttempt(false);
        return NextResponse.json(
          { error: 'Invalid 6-digit PIN. Please check the PIN sent to your email.' },
          { status: 401 }
        );
      }
      if (ownerProfile.pin === cleanPin) {
        const { error: pinUpdateError } = await (adminSupabase.from('profiles') as any)
          .update({ pin: pinHash, updatedat: new Date().toISOString() })
          .eq('id', ownerProfile.id);
        if (pinUpdateError) throw pinUpdateError;
      }

      await recordPinAttempt(true, {
        id: ownerProfile.id,
        name: ownerProfile.fullname || email,
        role: ownerProfile.role,
      });
      const ownerMetadata = (authUser?.user?.user_metadata || {}) as Record<string, unknown>;

      // Establish session using server client (and return session tokens so the browser client can also sync its session if needed)
      const supabase = await createServerSupabaseClient();
      let accessToken: string | null = null;
      let refreshToken: string | null = null;
      const { data: linkData, error: linkError } = await adminSupabase.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });

      if (!linkError && linkData?.properties?.hashed_token) {
        const { data: otpData, error: otpError } = await supabase.auth.verifyOtp({
          token_hash: linkData.properties.hashed_token,
          type: 'magiclink',
        });
        if (!otpError && otpData?.session && otpData.user?.id === ownerProfile.id) {
          accessToken = otpData.session.access_token;
          refreshToken = otpData.session.refresh_token;
        }
      }

      if (!accessToken || !refreshToken) {
        await recordPinAttempt(false, {
          id: ownerProfile.id,
          name: ownerProfile.fullname || email,
          role: ownerProfile.role,
        });
        return NextResponse.json(
          { error: 'Failed to establish the owner session. Please try again.' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        email,
        role: ownerProfile.role,
        accessToken,
        refreshToken,
        status: 'active',
        suspensionreason: effectiveOwnerStatus.statusreason || ownerMetadata.statusreason || null,
        suspendedat: ownerProfile.suspendedat || effectiveOwnerStatus.statuschangedat || ownerMetadata.statusupdatedat || null,
        suspensionendsat: effectiveOwnerStatus.suspendeduntil,
        redirect: '/owner/dashboard',
      });
    }

    return NextResponse.json({ error: 'Invalid portal specified.' }, { status: 400 });
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
          ? (err as { message: string }).message
          : 'Server error during PIN verification';
    console.error('PIN login error:', err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
