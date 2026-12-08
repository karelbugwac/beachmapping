
/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { createAdminClient } from '@/lib/supabase/server';
import {
  isAdministratorAccount,
  validateAdminMutationRequest,
  noStoreHeaders,
} from '@/lib/server/adminrequest';
import { isAllowedAdminResetTarget } from '@/lib/server/resetpolicy';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';
import { isAccountSoftDeleted } from '@/lib/utils/account-deletion';

async function checkRateLimit(
  adminClient: ReturnType<typeof createAdminClient>,
  adminId: string,
  targetId: string
) {
  const reserveRateLimit = adminClient.rpc as unknown as (
    functionName: 'reserve_admin_reset_rate_limit',
    args: {
      p_admin_id: string;
      p_target_user_id: string;
    }
  ) => Promise<{
    data: number | null;
    error: { message: string } | null;
  }>;

  const { data: retryAfter, error } = await reserveRateLimit(
    'reserve_admin_reset_rate_limit',
    {
      p_admin_id: adminId,
      p_target_user_id: targetId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  if (typeof retryAfter !== 'number') {
    throw new Error(
      'The reset rate limit could not be verified.'
    );
  }

  return retryAfter > 0 ? retryAfter : null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const originError = validateAdminMutationRequest(request);

  if (originError) {
    return originError;
  }

  try {
    const auth = await authorizeRoles(['admin']);

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.message },
        {
          status: auth.status,
          headers: noStoreHeaders(),
        }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const action = body?.action;

    // Validate the target user ID.
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id
      )
    ) {
      return NextResponse.json(
        { error: 'Account not found.' },
        {
          status: 404,
          headers: noStoreHeaders(),
        }
      );
    }

    // Validate the requested reset action.
    if (
      action !== 'reset_password' &&
      action !== 'reset_pin'
    ) {
      return NextResponse.json(
        { error: 'Invalid reset action.' },
        {
          status: 400,
          headers: noStoreHeaders(),
        }
      );
    }

    // Retrieve the target account.
    const [{ data: target, error: targetError }, { data: preCheckAuthData }] = await Promise.all([
      (auth.adminClient.from('profiles') as any)
        .select('id, email, fullname, role, pinresetrequired')
        .eq('id', id)
        .maybeSingle(),
      auth.adminClient.auth.admin.getUserById(id),
    ]);

    if (targetError) {
      throw targetError;
    }

    if (isAccountSoftDeleted(target, preCheckAuthData?.user)) {
      return NextResponse.json(
        { error: 'Restore this account before resetting its credentials.' },
        {
          status: 409,
          headers: noStoreHeaders(),
        }
      );
    }

    // Prevent resetting administrator accounts or the current admin.
    const roleMatches = isAllowedAdminResetTarget(
      action,
      target?.role
    );

    if (
      !target ||
      !roleMatches ||
      isAdministratorAccount(target) ||
      target.id === auth.user.id
    ) {
      return NextResponse.json(
        { error: "You don't have permission to do that." },
        {
          status: 403,
          headers: noStoreHeaders(),
        }
      );
    }

    // Apply rate limiting.
    const retryAfter = await checkRateLimit(
      auth.adminClient,
      auth.user.id,
      id
    );

    if (retryAfter) {
      return NextResponse.json(
        {
          error: 'Too many attempts. Please try again in a few minutes.',
        },
        {
          status: 429,
          headers: {
            ...noStoreHeaders(),
            'Retry-After': String(retryAfter),
          },
        }
      );
    }

    // PASSWORD RESET
    if (action === 'reset_password') {
      if (!target.email) {
        return NextResponse.json(
          { error: 'The account has no email address.' },
          {
            status: 400,
            headers: noStoreHeaders(),
          }
        );
      }

      // Verify that the authentication account exists.
      const {
        data: authUserData,
        error: authUserError,
      } = await auth.adminClient.auth.admin.getUserById(id);

      if (
        authUserError?.status === 404 ||
        (!authUserError && !authUserData.user?.email)
      ) {
        return NextResponse.json(
          {
            error: 'No registered authentication account exists for this user.',
          },
          {
            status: 404,
            headers: noStoreHeaders(),
          }
        );
      }

      if (authUserError) {
        throw authUserError;
      }

      const registeredEmail = authUserData.user?.email;

      if (!registeredEmail) {
        return NextResponse.json(
          {
            error: 'No registered authentication account exists for this user.',
          },
          {
            status: 404,
            headers: noStoreHeaders(),
          }
        );
      }

      // Verify the configured application URL.
      const configuredSiteUrl =
        process.env.SITE_URL ||
        process.env.NEXT_PUBLIC_SITE_URL;

      if (!configuredSiteUrl) {
        console.error(
          'Password reset requires SITE_URL or NEXT_PUBLIC_SITE_URL configuration.'
        );

        return NextResponse.json(
          {
            error: 'Something went wrong. Please try again.',
          },
          {
            status: 500,
            headers: noStoreHeaders(),
          }
        );
      }

      const siteUrl = new URL(configuredSiteUrl);

      // Send the password reset email.
      const { error: resetError } =
        await auth.adminClient.auth.resetPasswordForEmail(
          registeredEmail,
          {
            redirectTo: new URL(
              '/reset-password',
              siteUrl
            ).toString(),
          }
        );

      if (resetError) {
        console.error(
          'Admin password reset email could not be sent:',
          resetError.message
        );

        return NextResponse.json(
          {
            error: 'Could not send the password reset email. Please try again.',
          },
          {
            status: 502,
            headers: noStoreHeaders(),
          }
        );
      }
    } else {
      // PIN RESET
      const { error: resetError } =
        await (auth.adminClient.from('profiles') as any)
          .update({
            pin: null,
            pinresetrequired: true,
            updatedat: new Date().toISOString(),
          })
          .eq('id', id);

      if (resetError) {
        throw resetError;
      }

      // Notify the account owner.
      const { error: notificationError } =
        await (auth.adminClient.from('usernotifications') as any)
          .insert({
            userid: id,
            logindeviceid: null,
            type: 'pin_reset',
            title: 'Create a new owner PIN',
            message:
              'Your PIN was reset by an administrator. Create a new PIN the next time you sign in.',
            actionurl: '/owner/reset-pin',
          });

      if (notificationError) {
        throw notificationError;
      }
    }

    // Save the action to the existing admin activity log.
    const { error: auditError } =
      await (auth.adminClient.from('adminlog') as any)
        .insert({
          adminid: auth.user.id,
          targetuserid: id,
          action,
          reason: null,
        });

    if (auditError) {
      throw auditError;
    }

    const actionLabel =
      action === 'reset_password'
        ? 'Password reset requested'
        : 'PIN reset';

    // Save the action to the system audit logs.
    await tryWriteSystemAuditEvent(auth.adminClient, {
      actorId: auth.user.id,
      actorName: auth.user.email || 'Administrator',
      actorRole: 'admin',
      targetId: id,
      targetName: target.fullname || target.email,
      targetRole: target.role,
      action:
        action === 'reset_password'
          ? 'password_reset_requested'
          : 'pin_reset_requested',
      description: `${actionLabel} by an administrator.`,
      module: 'user_management',
      result: 'success',
    });

    return NextResponse.json(
      {
        success: true,
        message:
          action === 'reset_password'
            ? 'Password reset email sent.'
            : 'PIN reset. The owner must create a new PIN the next time they sign in.',
      },
      {
        headers: noStoreHeaders(),
      }
    );
  } catch (error: unknown) {
    console.error('Admin account reset failed:', error);

    return NextResponse.json(
      {
        error: 'Something went wrong. Please try again.',
      },
      {
        status: 500,
        headers: noStoreHeaders(),
      }
    );
  }
}
