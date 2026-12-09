import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { invalidateBeachesCache } from '@/lib/db/beaches';
import { insertAccountNotification } from '@/lib/server/accountstatus';
import { getTourRequestForBeach, approveTourRequest } from '@/lib/services/tourrequests';
import { getCoordinateRequestForBeach, approveCoordinateRequest } from '@/lib/services/coordinates';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';
import { trySendAccountLifecycleEmail } from '@/lib/services/adminAccountEmails';
import { resolveBeachDeletionState } from '@/lib/utils/beach-deletion';
import {
  fetchOrphanBeachDeletionLogs,
  permanentlyDeleteBeach,
  processScheduledBeachDeletions,
  resolveBeachOwnerProfile,
  softDeleteBeach,
} from '@/lib/server/beach-deletion';

export async function GET() {
  try {
    const auth = await authorizeRoles(['admin']);
    if (!auth.authorized) return NextResponse.json({ error: auth.message }, { status: auth.status });
    const adminClient = auth.adminClient;
    const [
      { data: rawBeaches, error },
      { data: authUsersData },
      { data: profilesData },
    ] = await Promise.all([
      (adminClient.from('beaches') as any)
        .select('*')
        .order('name', { ascending: true }),
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      (adminClient.from('profiles') as any).select('id, fullname, email'),
    ]);
    if (error) throw error;

    const beachesList = Array.isArray(rawBeaches) ? rawBeaches : [];
    const authUserById = new Map<string, any>();
    for (const user of authUsersData?.users || []) {
      authUserById.set(user.id, user);
    }
    const nameById = new Map<string, string>();
    for (const p of profilesData || []) {
      nameById.set(p.id, p.fullname || p.email || 'Administrator');
    }

    const orphanBeachIds = beachesList.filter((b: any) => !b.ownerid).map((b: any) => b.id);
    const orphanLogs = await fetchOrphanBeachDeletionLogs(adminClient, orphanBeachIds);

    const { purgedIds } = await processScheduledBeachDeletions(
      adminClient,
      beachesList,
      authUserById,
      orphanLogs
    );

    const enriched = beachesList
      .filter((b: any) => !purgedIds.has(b.id))
      .map((beach: any) => {
        const ownerAuth = beach.ownerid ? authUserById.get(beach.ownerid) : null;
        const fallbackLog = orphanLogs.get(beach.id) || null;
        const deletion = resolveBeachDeletionState(beach, ownerAuth, fallbackLog);
        return {
          ...beach,
          is_deleted: deletion.isDeleted,
          deletedat: deletion.deletedAt,
          purgeafter: deletion.purgeAfter,
          deletedby: deletion.deletedBy,
          deleted_by_name:
            deletion.deletedByName ||
            (deletion.deletedBy ? nameById.get(deletion.deletedBy) || 'Administrator' : null),
          deletereason: deletion.deleteReason,
          deletesource: deletion.deleteSource,
          days_until_purge: deletion.daysUntilPurge,
          deletionrequeststatus: deletion.hasPendingDeletionRequest ? 'pending' : null,
          deletionrequestedat: deletion.deletionRequestedAt,
          deletionscheduledfor: deletion.deletionScheduledFor,
          deletionrequestreason: deletion.deletionRequestReason,
          days_until_scheduled_deletion: deletion.daysUntilScheduledDeletion,
        };
      });

    return NextResponse.json(enriched, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load beach listings.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['admin']);
    if (!auth.authorized) return NextResponse.json({ error: auth.message }, { status: auth.status });
    const body = await request.json();
    const {
      id,
      name,
      description,
      status,
      virtualtoururl,
      latitude,
      longitude,
      location,
      contactphone,
      contactemail,
      coverimageurl,
      profileimageurl,
      openinghours,
      entrancefee,
      cottagefee,
      rules,
      images,
      suspensionreason,
      reasontype,
      suspendeduntil,
    } = body;

    if (typeof id !== 'string') {
      return NextResponse.json({ error: 'A beach ID is required.' }, { status: 400 });
    }

    const updates: Record<string, any> = {
      updatedat: new Date().toISOString(),
    };

    if (name !== undefined) updates.name = String(name).trim();
    if (description !== undefined) updates.description = String(description).trim();

    if (status !== undefined) {
      if (!['active', 'suspended'].includes(status)) {
        return NextResponse.json({ error: 'Invalid status. Expected "active" or "suspended".' }, { status: 400 });
      }
      updates.status = status;
    }

    if (virtualtoururl !== undefined) {
      updates.virtualtoururl = virtualtoururl ? String(virtualtoururl).trim() : null;
    }

    if (latitude !== undefined) {
      const parsedLat = parseFloat(String(latitude));
      if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
        return NextResponse.json({ error: 'Latitude must be between -90 and 90.' }, { status: 400 });
      }
      updates.latitude = parsedLat;
    }

    if (longitude !== undefined) {
      const parsedLng = parseFloat(String(longitude));
      if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
        return NextResponse.json({ error: 'Longitude must be between -180 and 180.' }, { status: 400 });
      }
      updates.longitude = parsedLng;
    }

    if (location !== undefined && typeof location === 'string') {
      updates.location = location.trim();
    }

    if (contactphone !== undefined) updates.contactphone = contactphone ? String(contactphone).trim() : null;
    if (contactemail !== undefined) updates.contactemail = contactemail ? String(contactemail).trim() : null;
    if (coverimageurl !== undefined) updates.coverimageurl = coverimageurl ? String(coverimageurl).trim() : null;
    if (profileimageurl !== undefined) updates.profileimageurl = profileimageurl ? String(profileimageurl).trim() : null;
    if (openinghours !== undefined) updates.openinghours = openinghours;
    if (entrancefee !== undefined) updates.entrancefee = entrancefee;
    if (cottagefee !== undefined) updates.cottagefee = cottagefee;
    if (rules !== undefined) updates.rules = rules;
    if (images !== undefined) updates.images = images;

    if (Object.keys(updates).length <= 1) {
      return NextResponse.json({ error: 'No valid fields provided to update.' }, { status: 400 });
    }

    const { data: existingBeach } = await (auth.adminClient.from('beaches') as any)
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!existingBeach) {
      return NextResponse.json({ error: 'Beach listing not found.' }, { status: 404 });
    }
    const existingOwner = await resolveBeachOwnerProfile(auth.adminClient, existingBeach);
    const existingOwnerAuth = existingOwner
      ? await auth.adminClient.auth.admin.getUserById(existingOwner.id).catch(() => ({ data: { user: null } }))
      : { data: { user: null } };
    const existingFallback = existingBeach.ownerid
      ? new Map()
      : await fetchOrphanBeachDeletionLogs(auth.adminClient, [existingBeach.id]);
    if (
      resolveBeachDeletionState(
        existingBeach,
        existingOwnerAuth?.data?.user || null,
        existingFallback.get(existingBeach.id) || null
      ).isDeleted
    ) {
      return NextResponse.json(
        { error: 'Restore this beach from Deleted Beaches before editing or changing its status.' },
        { status: 409 }
      );
    }

    const { data, error } = await (auth.adminClient.from('beaches') as any)
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: 'Beach listing not found.' }, { status: 404 });

    let statusEmailSent = false;
    // If status was changed (suspended or activated), also suspend/activate the beach owner's account and email the owner
    if (status !== undefined) {
      let ownerId: string | null = data.ownerid || existingOwner?.id || null;
      let ownerEmail: string | null = existingOwner?.email || existingOwnerAuth?.data?.user?.email || null;
      let ownerName: string | null = existingOwner?.fullname || null;
      if (!ownerId && data.contactemail) {
        const { data: ownerProfile } = await (auth.adminClient.from('profiles') as any)
          .select('id, role, fullname, email')
          .ilike('email', String(data.contactemail).trim())
          .maybeSingle();
        if (ownerProfile?.id && ['beach_owner', 'beach_manager'].includes(ownerProfile.role)) {
          ownerId = ownerProfile.id;
          ownerEmail = ownerEmail || ownerProfile.email || null;
          ownerName = ownerName || ownerProfile.fullname || null;
        }
      }
      if (!ownerId && data.name) {
        const { data: appMatch } = await (auth.adminClient.from('ownerapplications') as any)
          .select('applicantuserid, applicantemail, applicantfullname')
          .ilike('beachname', String(data.name).trim())
          .maybeSingle();
        if (appMatch?.applicantemail && !ownerEmail) {
          ownerEmail = String(appMatch.applicantemail).trim();
        }
        if (appMatch?.applicantfullname && !ownerName) {
          ownerName = String(appMatch.applicantfullname).trim();
        }
        if (appMatch?.applicantuserid) {
          ownerId = appMatch.applicantuserid;
        } else if (appMatch?.applicantemail) {
          const { data: ownerProfile } = await (auth.adminClient.from('profiles') as any)
            .select('id, role, fullname, email')
            .ilike('email', String(appMatch.applicantemail).trim())
            .maybeSingle();
          if (ownerProfile?.id && ['beach_owner', 'beach_manager'].includes(ownerProfile.role)) {
            ownerId = ownerProfile.id;
            ownerEmail = ownerEmail || ownerProfile.email || null;
            ownerName = ownerName || ownerProfile.fullname || null;
          }
        }
      }

      const nowIso = new Date().toISOString();
      const isSuspending = status === 'suspended';
      const cleanReason =
        isSuspending
          ? (typeof suspensionreason === 'string' && suspensionreason.trim()
              ? suspensionreason.trim()
              : `Your beach listing "${data.name}" has been suspended by the administrator.`)
          : null;
      const cleanReasonType =
        isSuspending
          ? (typeof reasontype === 'string' && reasontype.trim()
              ? reasontype.trim()
              : 'Beach listing suspended')
          : null;
      const cleanSuspendedUntil =
        isSuspending && typeof suspendeduntil === 'string' && suspendeduntil.trim()
          ? suspendeduntil.trim()
          : null;

      if (ownerId && ownerId !== auth.user.id) {
        try {
          await (auth.adminClient.from('profiles') as any)
            .update({
              accountstatus: isSuspending ? 'suspended' : 'active',
              status: isSuspending ? 'suspended' : 'active',
              statusreason: cleanReason,
              suspensionreason: cleanReason,
              statusreasontype: cleanReasonType,
              suspendeduntil: cleanSuspendedUntil,
              suspensionendsat: cleanSuspendedUntil,
              suspendedat: isSuspending ? nowIso : null,
              statuschangedby: auth.user.id,
              statuschangedat: nowIso,
              updatedat: nowIso,
            })
            .eq('id', ownerId);
        } catch {
          // Best-effort if DB trigger blocks profile write
        }

        try {
          const { data: authTargetData } = await auth.adminClient.auth.admin.getUserById(ownerId);
          if (!ownerEmail && authTargetData?.user?.email) {
            ownerEmail = authTargetData.user.email;
          }
          const existingAppMeta = (authTargetData?.user?.app_metadata || {}) as Record<string, any>;
          await auth.adminClient.auth.admin.updateUserById(ownerId, {
            ban_duration: 'none',
            app_metadata: {
              ...existingAppMeta,
              accountstatus: isSuspending ? 'suspended' : 'active',
              status: isSuspending ? 'suspended' : 'active',
              statusreason: cleanReason,
              statusreasontype: cleanReasonType,
              suspendeduntil: cleanSuspendedUntil,
              statuschangedby: auth.user.id,
              statuschangedat: nowIso,
            },
          });
        } catch (err) {
          console.warn('Could not sync owner auth app_metadata on beach status change:', err);
        }

        try {
          await (auth.adminClient.from('adminlog') as any).insert({
            adminid: auth.user.id,
            targetuserid: ownerId,
            action: 'status_change',
            fromstatus: isSuspending ? 'active' : 'suspended',
            tostatus: isSuspending ? 'suspended' : 'active',
            reason: cleanReason || `Beach "${data.name}" activated`,
            reasontype: cleanReasonType,
          });
        } catch {
          // Non-fatal
        }

        try {
          await insertAccountNotification(auth.adminClient, {
            userid: ownerId,
            type: 'accountstatus',
            title: isSuspending ? 'Beach & account suspended' : 'Beach & account activated',
            message: isSuspending
              ? `Your beach "${data.name}" and owner account have been suspended. Reason: ${cleanReason}`
              : `Your beach "${data.name}" and owner account have been re-activated.`,
            actionurl: '/owner/account',
          });
        } catch {
          // Non-fatal
        }
      }

      const recipientEmail = ownerEmail || (typeof data.contactemail === 'string' && data.contactemail.trim() ? data.contactemail.trim() : null);
      if (recipientEmail) {
        const durationText = isSuspending
          ? cleanSuspendedUntil
            ? `Until ${new Date(cleanSuspendedUntil).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
            : 'Until lifted by an administrator'
          : null;
        statusEmailSent = await trySendAccountLifecycleEmail({
          to: recipientEmail,
          name: ownerName || data.name || 'Beach Owner',
          subject: isSuspending
            ? `Beach Listing Suspended — ${data.name}`
            : `Beach Listing Reactivated — ${data.name}`,
          heading: isSuspending ? 'Beach Listing Suspended' : 'Beach Listing Reactivated',
          tone: isSuspending ? 'danger' : 'success',
          bodyLines: isSuspending
            ? [
                `Your beach listing "${data.name}" has been suspended by a Dagat Ta Bai administrator.`,
                'While suspended, your beach listing is hidden from public pages and the map, and your Beach Owner portal access is paused.',
                'If you believe this was a mistake or would like to resolve this issue, please contact our team.',
              ]
            : [
                `Good news! Your beach listing "${data.name}" and Beach Owner account have been reactivated by an administrator.`,
                'Your beach listing is now visible again on Dagat Ta Bai and you can sign in to the Beach Owner Portal.',
              ],
          reasonType: isSuspending ? cleanReasonType : null,
          reason: isSuspending ? cleanReason : null,
          durationText,
        });
      }
    }

    // Sync any pending tour or coordinate requests if admin directly updated those fields
    try {
      if (virtualtoururl !== undefined && updates.virtualtoururl) {
        const pendingTour = await getTourRequestForBeach(id);
        if (pendingTour && pendingTour.status === 'review') {
          await approveTourRequest({
            beachId: id,
            reviewerId: auth.user.id,
            overrideTourUrl: updates.virtualtoururl,
          });
        }
      }
      if (latitude !== undefined && longitude !== undefined) {
        const pendingCoord = await getCoordinateRequestForBeach(id);
        if (pendingCoord && pendingCoord.status === 'pending') {
          await approveCoordinateRequest({
            beachId: id,
            reviewerId: auth.user.id,
          });
          // Re-apply the admin's exact coordinates in case they differed from the request
          await (auth.adminClient.from('beaches') as any)
            .update({
              latitude: updates.latitude,
              longitude: updates.longitude,
              ...(updates.location ? { location: updates.location } : {}),
            })
            .eq('id', id);
        }
      }
    } catch {
      // Non-fatal if request sync fails
    }

    await tryWriteSystemAuditEvent(auth.adminClient, {
      actorId: auth.user.id,
      actorName: auth.user.email || 'Administrator',
      actorRole: 'admin',
      targetId: id,
      targetName: data.name,
      targetRole: 'beach_listing',
      action: 'beach_listing_updated',
      description: 'Administrator updated a beach listing.',
      module: 'beach_management',
      result: 'success',
    });

    invalidateBeachesCache();
    revalidatePath('/', 'layout');
    revalidatePath('/map');
    return NextResponse.json({ success: true, beach: data, emailSent: statusEmailSent });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update beach listing.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['admin']);
    if (!auth.authorized) return NextResponse.json({ error: auth.message }, { status: auth.status });

    const body = await request.json().catch(() => ({}));
    const id = body?.id || request.nextUrl.searchParams.get('id');
    const permanent = body?.permanent === true;
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : null;
    if (typeof id !== 'string' || !id.trim()) {
      return NextResponse.json({ error: 'A beach ID is required.' }, { status: 400 });
    }

    const adminClient = auth.adminClient;
    const [{ data: beach, error: fetchError }, { data: adminProfile }] = await Promise.all([
      (adminClient.from('beaches') as any)
        .select('*')
        .eq('id', id)
        .maybeSingle(),
      (adminClient.from('profiles') as any)
        .select('fullname, email')
        .eq('id', auth.user.id)
        .maybeSingle(),
    ]);

    if (fetchError) throw fetchError;
    if (!beach) {
      return NextResponse.json({ error: 'Beach listing not found.' }, { status: 404 });
    }

    const adminName = adminProfile?.fullname || adminProfile?.email || auth.user.email || 'Administrator';

    if (permanent) {
      const { ownerDeleted } = await permanentlyDeleteBeach(adminClient, {
        beach,
        actorId: auth.user.id,
        actorName: adminName,
        actorRole: 'admin',
        reason: reason || `Administrator permanently deleted "${beach.name}".`,
        skipOwnerId: auth.user.id,
      });

      return NextResponse.json({
        success: true,
        permanent: true,
        ownerDeleted,
        message: ownerDeleted
          ? 'Beach listing and beach owner account permanently deleted.'
          : 'Beach listing permanently deleted.',
      });
    }

    const result = await softDeleteBeach(adminClient, {
      beach,
      actorId: auth.user.id,
      actorName: adminName,
      actorRole: 'admin',
      reason,
      source: 'admin',
      skipOwnerId: auth.user.id,
    });

    return NextResponse.json({
      success: true,
      permanent: false,
      ...result,
      message: `"${beach.name}" deleted and stored for 30 days in Deleted Beaches.`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete beach listing.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
