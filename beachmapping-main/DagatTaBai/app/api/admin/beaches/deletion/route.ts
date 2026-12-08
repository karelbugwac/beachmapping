/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { validateAdminMutationRequest, noStoreHeaders } from '@/lib/server/adminrequest';
import { validateSafeText } from '@/lib/validation/safe-text';
import { ADMIN_MESSAGES } from '@/lib/validation/admin-messages';
import { resolveBeachDeletionState, type BeachDeleteSource } from '@/lib/utils/beach-deletion';
import {
  cancelOwnerBeachDeletionRequest,
  fetchOrphanBeachDeletionLogs,
  permanentlyDeleteBeach,
  resolveBeachOwnerProfile,
  restoreDeletedBeach,
  softDeleteBeach,
} from '@/lib/server/beach-deletion';

export const dynamic = 'force-dynamic';

const allowedActions = [
  'soft_delete',
  'restore',
  'permanent_delete',
  'cancel_deletion_request',
] as const;

export async function POST(request: NextRequest) {
  const originError = validateAdminMutationRequest(request);
  if (originError) return originError;

  try {
    const auth = await authorizeRoles(['admin']);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.message }, { status: auth.status, headers: noStoreHeaders() });
    }

    const body = await request.json().catch(() => ({}));
    const action = body?.action;
    const beachId = typeof body?.id === 'string' ? body.id.trim() : '';

    if (!allowedActions.includes(action)) {
      return NextResponse.json({ error: ADMIN_MESSAGES.notAllowed }, { status: 400, headers: noStoreHeaders() });
    }
    if (!beachId) {
      return NextResponse.json({ error: 'A beach ID is required.' }, { status: 400, headers: noStoreHeaders() });
    }

    const adminClient = auth.adminClient;
    const { data: beach, error: beachError } = await (adminClient.from('beaches') as any)
      .select('*')
      .eq('id', beachId)
      .maybeSingle();
    if (beachError) throw beachError;
    if (!beach) {
      return NextResponse.json({ error: 'Beach listing not found.' }, { status: 404, headers: noStoreHeaders() });
    }

    const [ownerProfile, adminProfileResult, fallbackLogs] = await Promise.all([
      resolveBeachOwnerProfile(adminClient, beach),
      (adminClient.from('profiles') as any)
        .select('fullname, email')
        .eq('id', auth.user.id)
        .maybeSingle(),
      beach.ownerid ? Promise.resolve(new Map()) : fetchOrphanBeachDeletionLogs(adminClient, [beach.id]),
    ]);
    const ownerAuthData = ownerProfile
      ? await adminClient.auth.admin.getUserById(ownerProfile.id).catch(() => ({ data: { user: null } }))
      : { data: { user: null } };
    const ownerAuthUser = ownerAuthData?.data?.user || null;
    const adminName =
      adminProfileResult.data?.fullname ||
      adminProfileResult.data?.email ||
      auth.user.email ||
      'Administrator';

    const state = resolveBeachDeletionState(
      beach,
      ownerAuthUser,
      fallbackLogs.get(beach.id) || null
    );

    if (action === 'soft_delete') {
      if (state.isDeleted) {
        return NextResponse.json(
          { error: 'This beach is already in Deleted Beaches.' },
          { status: 409, headers: noStoreHeaders() }
        );
      }
      const rawReason = typeof body?.reason === 'string' ? body.reason : '';
      const reasonValidation = validateSafeText(rawReason, {
        min: 0,
        max: 500,
        maxLines: 5,
        tooLongMessage: ADMIN_MESSAGES.reasonTooLong,
        tooManyLinesMessage: ADMIN_MESSAGES.reasonTooManyLines,
      });
      if (!reasonValidation.ok) {
        return NextResponse.json({ error: reasonValidation.error }, { status: 400, headers: noStoreHeaders() });
      }

      const source: BeachDeleteSource = state.hasPendingDeletionRequest ? 'owner_request' : 'admin';
      const result = await softDeleteBeach(adminClient, {
        beach,
        actorId: auth.user.id,
        actorName: adminName,
        actorRole: 'admin',
        reason: reasonValidation.value || state.deletionRequestReason || null,
        source,
        skipOwnerId: auth.user.id,
      });

      return NextResponse.json(
        {
          success: true,
          ...result,
          message: `"${beach.name}" deleted and stored for 30 days in Deleted Beaches.`,
        },
        { headers: noStoreHeaders() }
      );
    }

    if (action === 'restore') {
      if (!state.isDeleted) {
        return NextResponse.json(
          { error: 'This beach is not currently deleted.' },
          { status: 409, headers: noStoreHeaders() }
        );
      }
      const { ownerRestored } = await restoreDeletedBeach(adminClient, {
        beach,
        adminId: auth.user.id,
        adminName,
      });

      return NextResponse.json(
        {
          success: true,
          ownerRestored,
          message: ownerRestored
            ? `"${beach.name}" and its beach owner account have been restored.`
            : `"${beach.name}" has been restored and is active again.`,
        },
        { headers: noStoreHeaders() }
      );
    }

    if (action === 'permanent_delete') {
      if (!state.isDeleted) {
        return NextResponse.json(
          { error: 'Only beaches in Deleted Beaches can be permanently deleted.' },
          { status: 409, headers: noStoreHeaders() }
        );
      }
      const { ownerDeleted } = await permanentlyDeleteBeach(adminClient, {
        beach,
        actorId: auth.user.id,
        actorName: adminName,
        actorRole: 'admin',
        reason: `Administrator permanently deleted "${beach.name}" from the 30-day archive.`,
        skipOwnerId: auth.user.id,
      });

      return NextResponse.json(
        {
          success: true,
          ownerDeleted,
          message: ownerDeleted
            ? `"${beach.name}" and its beach owner account were permanently deleted.`
            : `"${beach.name}" was permanently deleted.`,
        },
        { headers: noStoreHeaders() }
      );
    }

    if (action === 'cancel_deletion_request') {
      if (!state.hasPendingDeletionRequest) {
        return NextResponse.json(
          { error: 'This beach does not have a pending deletion request.' },
          { status: 409, headers: noStoreHeaders() }
        );
      }

      await cancelOwnerBeachDeletionRequest(adminClient, {
        beach,
        ownerProfile,
        ownerAuthUser,
        actorId: auth.user.id,
        actorName: adminName,
        actorRole: 'admin',
        cancelledByAdmin: true,
      });

      return NextResponse.json(
        {
          success: true,
          message: `Deletion request for "${beach.name}" cancelled and owner notified.`,
        },
        { headers: noStoreHeaders() }
      );
    }

    return NextResponse.json({ error: ADMIN_MESSAGES.notAllowed }, { status: 400, headers: noStoreHeaders() });
  } catch (error: unknown) {
    console.error('Admin beach deletion action failed:', error);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500, headers: noStoreHeaders() }
    );
  }
}
