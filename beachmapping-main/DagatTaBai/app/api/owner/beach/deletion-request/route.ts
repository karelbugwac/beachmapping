/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { createAdminClient } from '@/lib/supabase/server';
import {
  BEACH_DELETION_PROCESS_DAYS,
  resolveBeachDeletionState,
} from '@/lib/utils/beach-deletion';
import {
  cancelOwnerBeachDeletionRequest,
  requestOwnerBeachDeletion,
} from '@/lib/server/beach-deletion';
import { validateSafeText } from '@/lib/validation/safe-text';

export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'private, no-store, max-age=0' };

async function loadOwnerBeachContext(userId: string, requestedBeachId?: string | null) {
  const adminClient = createAdminClient();
  let beachQuery = (adminClient.from('beaches') as any)
    .select('*')
    .eq('ownerid', userId);
  if (requestedBeachId) {
    beachQuery = beachQuery.eq('id', requestedBeachId);
  }
  const [
    { data: beaches, error: beachError },
    { data: profile },
    { data: authData },
  ] = await Promise.all([
    beachQuery.order('createdat', { ascending: true }).limit(1),
    (adminClient.from('profiles') as any)
      .select('id, fullname, email, role')
      .eq('id', userId)
      .maybeSingle(),
    adminClient.auth.admin.getUserById(userId),
  ]);
  if (beachError) throw beachError;

  const beach = Array.isArray(beaches) && beaches.length > 0 ? beaches[0] : null;
  const authUser = authData?.user || null;
  const state = beach ? resolveBeachDeletionState(beach, authUser) : null;
  return { adminClient, beach, profile, authUser, state };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['beach_owner', 'beach_manager']);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.message }, { status: auth.status, headers: noStore });
    }

    const beachId = request.nextUrl.searchParams.get('beachid');
    const { beach, state } = await loadOwnerBeachContext(auth.user.id, beachId);
    if (!beach || !state) {
      return NextResponse.json({ deletionRequest: null }, { headers: noStore });
    }

    return NextResponse.json(
      {
        deletionRequest:
          state.hasPendingDeletionRequest && state.deletionRequestedAt
            ? {
                beachId: beach.id,
                beachName: beach.name || 'Your Beach',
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
    console.error('Failed to load beach deletion request status:', error);
    return NextResponse.json(
      { error: 'Could not load your beach deletion request status.' },
      { status: 500, headers: noStore }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['beach_owner', 'beach_manager']);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.message }, { status: auth.status, headers: noStore });
    }

    const body = await request.json().catch(() => ({}));
    const requestedBeachId = typeof body?.beachId === 'string' ? body.beachId.trim() : null;
    const rawReason = typeof body?.reason === 'string' ? body.reason : '';
    const reasonValidation = validateSafeText(rawReason, { max: 300, maxLines: 5 });
    if (!reasonValidation.ok) {
      return NextResponse.json(
        { error: reasonValidation.error || 'Please enter a valid reason (up to 300 characters).' },
        { status: 400, headers: noStore }
      );
    }

    const { adminClient, beach, profile, authUser, state } = await loadOwnerBeachContext(
      auth.user.id,
      requestedBeachId
    );
    if (!beach || !state) {
      return NextResponse.json(
        { error: 'No beach listing found for your account.' },
        { status: 404, headers: noStore }
      );
    }
    if (state.isDeleted) {
      return NextResponse.json(
        { error: 'This beach listing has already been deleted.' },
        { status: 409, headers: noStore }
      );
    }
    if (state.hasPendingDeletionRequest) {
      return NextResponse.json(
        {
          error: 'A deletion request for this beach is already on process.',
          deletionRequest: {
            beachId: beach.id,
            beachName: beach.name || 'Your Beach',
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

    const created = await requestOwnerBeachDeletion(adminClient, {
      beach,
      ownerId: auth.user.id,
      ownerName: profile?.fullname || auth.user.email || 'Beach Owner',
      ownerEmail: profile?.email || auth.user.email || '',
      ownerRole: profile?.role || auth.role || 'beach_owner',
      reason: reasonValidation.value || null,
      authUser,
    });

    return NextResponse.json(
      {
        success: true,
        deletionRequest: created,
        message: `Your request to delete "${beach.name}" is now on process for ${BEACH_DELETION_PROCESS_DAYS} days.`,
      },
      { status: 201, headers: noStore }
    );
  } catch (error: unknown) {
    console.error('Failed to submit beach deletion request:', error);
    return NextResponse.json(
      { error: 'Could not submit your beach deletion request. Please try again.' },
      { status: 500, headers: noStore }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['beach_owner', 'beach_manager']);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.message }, { status: auth.status, headers: noStore });
    }

    const beachId = request.nextUrl.searchParams.get('beachid');
    const { adminClient, beach, profile, authUser, state } = await loadOwnerBeachContext(
      auth.user.id,
      beachId
    );
    if (!beach || !state || !state.hasPendingDeletionRequest) {
      return NextResponse.json(
        { error: 'You do not have an active beach deletion request.' },
        { status: 404, headers: noStore }
      );
    }

    await cancelOwnerBeachDeletionRequest(adminClient, {
      beach,
      ownerProfile: {
        id: auth.user.id,
        fullname: profile?.fullname || null,
        email: profile?.email || auth.user.email || null,
        role: profile?.role || auth.role || 'beach_owner',
      },
      ownerAuthUser: authUser,
      actorId: auth.user.id,
      actorName: profile?.fullname || auth.user.email || 'Beach Owner',
      actorRole: profile?.role || auth.role || 'beach_owner',
      cancelledByAdmin: false,
    });

    return NextResponse.json(
      {
        success: true,
        deletionRequest: null,
        message: `Your deletion request for "${beach.name}" has been cancelled.`,
      },
      { headers: noStore }
    );
  } catch (error: unknown) {
    console.error('Failed to cancel beach deletion request:', error);
    return NextResponse.json(
      { error: 'Could not cancel your beach deletion request. Please try again.' },
      { status: 500, headers: noStore }
    );
  }
}
