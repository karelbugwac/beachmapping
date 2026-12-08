/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/db/auth';
import { createAdminClient } from '@/lib/supabase/server';
import { resolveAccountDeletionState, USER_DELETION_PROCESS_DAYS } from '@/lib/utils/account-deletion';
import {
  cancelUserDeletionRequest,
  requestUserAccountDeletion,
} from '@/lib/server/account-deletion';
import { validateSafeText } from '@/lib/validation/safe-text';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'private, no-store, max-age=0' };

async function loadUserDeletionState(userId: string) {
  const adminClient = createAdminClient();
  const [{ data: profile }, { data: authData }] = await Promise.all([
    (adminClient.from('profiles') as any)
      .select('id, fullname, email, role')
      .eq('id', userId)
      .maybeSingle(),
    adminClient.auth.admin.getUserById(userId),
  ]);

  let profileDeletionFields: Record<string, any> | null = null;
  try {
    const { data: extProfile, error: extError } = await (adminClient.from('profiles') as any)
      .select('deletedat, purgeafter, deletedby, deletereason, deletesource, deletionrequestedat, deletionscheduledfor, deletionrequestreason, deletionrequeststatus')
      .eq('id', userId)
      .maybeSingle();
    if (!extError && extProfile) {
      profileDeletionFields = extProfile;
    }
  } catch {
    // Optional columns may not be migrated yet; app_metadata handles persistence.
  }

  const state = resolveAccountDeletionState(profileDeletionFields, authData?.user);
  return { adminClient, profile, authUser: authData?.user || null, state };
}

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: noStore });
    }

    const { state } = await loadUserDeletionState(session.id);
    return NextResponse.json(
      {
        deletionRequest:
          state.hasPendingDeletionRequest && state.deletionRequestedAt
            ? {
                status: 'pending' as const,
                requestedAt: state.deletionRequestedAt,
                scheduledFor: state.deletionScheduledFor,
                daysRemaining: state.daysUntilScheduledDeletion,
                reason: state.deletionRequestReason,
              }
            : null,
      },
      { headers: noStore }
    );
  } catch (error: unknown) {
    console.error('Failed to load deletion request status:', error);
    return NextResponse.json(
      { error: 'Could not load your account deletion request status.' },
      { status: 500, headers: noStore }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: noStore });
    }
    if (session.role === 'admin') {
      return NextResponse.json(
        { error: 'Administrator accounts cannot submit self-service deletion requests.' },
        { status: 403, headers: noStore }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawReason = typeof body?.reason === 'string' ? body.reason : '';
    const reasonValidation = validateSafeText(rawReason, { max: 300, maxLines: 5 });
    if (!reasonValidation.ok) {
      return NextResponse.json(
        { error: reasonValidation.error || 'Please enter a valid reason (up to 300 characters).' },
        { status: 400, headers: noStore }
      );
    }

    const { adminClient, profile, authUser, state } = await loadUserDeletionState(session.id);
    if (state.isDeleted) {
      return NextResponse.json(
        { error: 'This account has already been deleted.' },
        { status: 409, headers: noStore }
      );
    }
    if (state.hasPendingDeletionRequest) {
      return NextResponse.json(
        {
          error: 'An account deletion request is already on process for your account.',
          deletionRequest: {
            status: 'pending',
            requestedAt: state.deletionRequestedAt,
            scheduledFor: state.deletionScheduledFor,
            daysRemaining: state.daysUntilScheduledDeletion,
            reason: state.deletionRequestReason,
          },
        },
        { status: 409, headers: noStore }
      );
    }

    const created = await requestUserAccountDeletion(adminClient, {
      userId: session.id,
      name: profile?.fullname || session.fullname,
      email: profile?.email || session.email,
      role: profile?.role || session.role,
      reason: reasonValidation.value || null,
      authUser,
    });

    return NextResponse.json(
      {
        success: true,
        deletionRequest: created,
        message: `Your account deletion request is now on process for ${USER_DELETION_PROCESS_DAYS} days.`,
      },
      { status: 201, headers: noStore }
    );
  } catch (error: unknown) {
    console.error('Failed to submit account deletion request:', error);
    return NextResponse.json(
      { error: 'Could not submit your account deletion request. Please try again.' },
      { status: 500, headers: noStore }
    );
  }
}

export async function DELETE() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: noStore });
    }

    const { adminClient, profile, authUser, state } = await loadUserDeletionState(session.id);
    if (!state.hasPendingDeletionRequest) {
      return NextResponse.json(
        { error: 'You do not have an active account deletion request.' },
        { status: 404, headers: noStore }
      );
    }

    await cancelUserDeletionRequest(adminClient, {
      target: {
        id: session.id,
        fullname: profile?.fullname || session.fullname,
        email: profile?.email || session.email,
        role: profile?.role || session.role,
      },
      authUser,
      actorId: session.id,
      actorName: profile?.fullname || session.fullname || session.email,
      actorRole: profile?.role || session.role,
      cancelledByAdmin: false,
    });

    return NextResponse.json(
      {
        success: true,
        deletionRequest: null,
        message: 'Your account deletion request has been cancelled.',
      },
      { headers: noStore }
    );
  } catch (error: unknown) {
    console.error('Failed to cancel account deletion request:', error);
    return NextResponse.json(
      { error: 'Could not cancel your account deletion request. Please try again.' },
      { status: 500, headers: noStore }
    );
  }
}
