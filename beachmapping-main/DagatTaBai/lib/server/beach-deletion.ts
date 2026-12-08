/* eslint-disable @typescript-eslint/no-explicit-any */
import { revalidatePath } from 'next/cache';
import type { createAdminClient } from '@/lib/supabase/server';
import { invalidateBeachesCache } from '@/lib/db/beaches';
import { insertAccountNotification } from '@/lib/server/accountstatus';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';
import { trySendAccountLifecycleEmail } from '@/lib/services/adminAccountEmails';
import { addDaysIso } from '@/lib/utils/account-deletion';
import {
  BEACH_DELETE_RETENTION_DAYS,
  BEACH_DELETION_PROCESS_DAYS,
  resolveBeachDeletionState,
  type BeachDeleteSource,
  type BeachDeletionFallbackLog,
  type BeachDeletionFields,
} from '@/lib/utils/beach-deletion';
import {
  permanentlyDeleteAccount,
  restoreDeletedAccount,
  softDeleteAccount,
} from '@/lib/server/account-deletion';

type AdminClient = ReturnType<typeof createAdminClient>;

export interface TargetBeachRecord extends BeachDeletionFields {
  id: string;
  name?: string | null;
  ownerid?: string | null;
  contactemail?: string | null;
  status?: string | null;
}

function formatReadableDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

async function tryUpdateBeachColumns(
  adminClient: AdminClient,
  beachId: string,
  fullPayload: Record<string, any>,
  fallbackPayload: Record<string, any>
): Promise<boolean> {
  try {
    const { error } = await (adminClient.from('beaches') as any)
      .update(fullPayload)
      .eq('id', beachId);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204') {
      if (Object.keys(fallbackPayload).length === 0) return true;
      const { error: fallbackError } = await (adminClient.from('beaches') as any)
        .update(fallbackPayload)
        .eq('id', beachId);
      if (!fallbackError) return true;
      console.warn('Beach fallback update warning:', fallbackError.message);
      return false;
    }
    console.warn('Beach update warning:', error.message);
    return false;
  } catch (err) {
    console.warn('Beach update exception:', err);
    return false;
  }
}

export async function resolveBeachOwnerProfile(
  adminClient: AdminClient,
  beach: Pick<TargetBeachRecord, 'ownerid' | 'contactemail' | 'name'>
): Promise<{ id: string; fullname: string | null; email: string | null; role: string; accountstatus?: string | null } | null> {
  let ownerId: string | null = beach.ownerid || null;

  if (!ownerId && beach.contactemail) {
    const { data: ownerProfile } = await (adminClient.from('profiles') as any)
      .select('id, fullname, email, role, accountstatus')
      .ilike('email', String(beach.contactemail).trim())
      .maybeSingle();
    if (ownerProfile?.id && ['beach_owner', 'beach_manager'].includes(ownerProfile.role)) {
      return ownerProfile;
    }
  }

  if (!ownerId && beach.name) {
    const { data: appMatch } = await (adminClient.from('ownerapplications') as any)
      .select('applicantuserid, applicantemail')
      .ilike('beachname', String(beach.name).trim())
      .maybeSingle();
    if (appMatch?.applicantuserid) {
      ownerId = appMatch.applicantuserid;
    } else if (appMatch?.applicantemail) {
      const { data: ownerProfile } = await (adminClient.from('profiles') as any)
        .select('id, fullname, email, role, accountstatus')
        .ilike('email', String(appMatch.applicantemail).trim())
        .maybeSingle();
      if (ownerProfile?.id && ['beach_owner', 'beach_manager'].includes(ownerProfile.role)) {
        return ownerProfile;
      }
    }
  }

  if (!ownerId) return null;

  const { data: profile } = await (adminClient.from('profiles') as any)
    .select('id, fullname, email, role, accountstatus')
    .eq('id', ownerId)
    .maybeSingle();
  if (!profile?.id) return null;
  return profile;
}

async function updateOwnerBeachMeta(
  adminClient: AdminClient,
  ownerId: string,
  beachId: string,
  entry: Record<string, any> | null,
  existingAuthUser?: { app_metadata?: Record<string, any> | null } | null
): Promise<Record<string, any>> {
  let appMeta = existingAuthUser?.app_metadata;
  if (!appMeta) {
    const { data } = await adminClient.auth.admin.getUserById(ownerId);
    appMeta = (data?.user?.app_metadata || {}) as Record<string, any>;
  }
  const currentMap =
    appMeta && typeof appMeta.beachdeletions === 'object' && appMeta.beachdeletions && !Array.isArray(appMeta.beachdeletions)
      ? { ...(appMeta.beachdeletions as Record<string, any>) }
      : {};
  if (entry === null) {
    delete currentMap[beachId];
  } else {
    currentMap[beachId] = entry;
  }

  const { error } = await adminClient.auth.admin.updateUserById(ownerId, {
    app_metadata: {
      ...(appMeta || {}),
      beachdeletions: currentMap,
    },
  });
  if (error) throw error;
  return { ...(appMeta || {}), beachdeletions: currentMap };
}

export async function fetchOrphanBeachDeletionLogs(
  adminClient: AdminClient,
  beachIds: string[]
): Promise<Map<string, BeachDeletionFallbackLog>> {
  const result = new Map<string, BeachDeletionFallbackLog>();
  if (beachIds.length === 0) return result;
  try {
    const { data } = await (adminClient.from('systemlogs') as any)
      .select('targetid, action, createdat, actorid, actorname, description')
      .in('targetid', beachIds)
      .in('action', ['beach_deleted', 'beach_restored', 'beach_permanently_deleted'])
      .order('createdat', { ascending: false });
    for (const row of data || []) {
      if (row.targetid && !result.has(row.targetid)) {
        result.set(row.targetid, row);
      }
    }
  } catch (err) {
    console.warn('Could not load beach deletion fallback logs:', err);
  }
  return result;
}

export async function requestOwnerBeachDeletion(
  adminClient: AdminClient,
  options: {
    beach: TargetBeachRecord;
    ownerId: string;
    ownerName: string;
    ownerEmail: string;
    ownerRole: string;
    reason?: string | null;
    authUser?: { app_metadata?: Record<string, any> | null } | null;
  }
) {
  const now = new Date().toISOString();
  const scheduledFor = addDaysIso(now, BEACH_DELETION_PROCESS_DAYS);
  const cleanReason = options.reason?.trim() || null;
  const beachName = options.beach.name || 'your beach';

  await updateOwnerBeachMeta(
    adminClient,
    options.ownerId,
    options.beach.id,
    {
      deletedat: null,
      purgeafter: null,
      deletedby: null,
      deletedbyname: null,
      deletereason: null,
      deletesource: null,
      deletionrequeststatus: 'pending',
      deletionrequestedat: now,
      deletionscheduledfor: scheduledFor,
      deletionrequestreason: cleanReason,
    },
    options.authUser
  );

  await tryUpdateBeachColumns(
    adminClient,
    options.beach.id,
    {
      deletionrequeststatus: 'pending',
      deletionrequestedat: now,
      deletionscheduledfor: scheduledFor,
      deletionrequestreason: cleanReason,
      updatedat: now,
    },
    { updatedat: now }
  );

  const scheduledDateText = formatReadableDate(scheduledFor);

  await insertAccountNotification(adminClient, {
    userid: options.ownerId,
    type: 'accountstatus',
    title: 'Beach deletion request is on process',
    message: `Your request to delete "${beachName}" is currently on process for ${BEACH_DELETION_PROCESS_DAYS} days (scheduled on ${scheduledDateText}). You can cancel this request anytime before then in Beach Owner Settings.`,
    actionurl: '/owner/account',
  }).catch(() => {});

  await tryWriteSystemAuditEvent(adminClient, {
    actorId: options.ownerId,
    actorName: options.ownerName || options.ownerEmail,
    actorRole: options.ownerRole || 'beach_owner',
    targetId: options.beach.id,
    targetName: beachName,
    targetRole: 'beach_listing',
    action: 'beach_deletion_requested',
    description: `Beach owner requested deletion of "${beachName}" (${BEACH_DELETION_PROCESS_DAYS}-day processing until ${scheduledDateText}).`,
    module: 'beach_management',
    result: 'success',
  });

  if (options.ownerEmail) {
    await trySendAccountLifecycleEmail({
      to: options.ownerEmail,
      name: options.ownerName || 'Beach Owner',
      subject: `Deletion request for ${beachName} is on process`,
      heading: 'Beach Deletion Request On Process (7 Days)',
      bodyLines: [
        `We received your request to delete "${beachName}". Your request is currently on process for ${BEACH_DELETION_PROCESS_DAYS} days and is scheduled for ${scheduledDateText}.`,
        'If you change your mind, you can cancel this request anytime during the 7-day period from your Beach Owner Settings.',
      ],
    });
  }

  return {
    beachId: options.beach.id,
    beachName,
    status: 'pending' as const,
    requestedAt: now,
    scheduledFor,
    reason: cleanReason,
    daysRemaining: BEACH_DELETION_PROCESS_DAYS,
  };
}

export async function cancelOwnerBeachDeletionRequest(
  adminClient: AdminClient,
  options: {
    beach: TargetBeachRecord;
    ownerProfile: { id: string; fullname: string | null; email: string | null; role: string } | null;
    ownerAuthUser?: { app_metadata?: Record<string, any> | null; email?: string | null } | null;
    actorId: string;
    actorName: string;
    actorRole: string;
    cancelledByAdmin: boolean;
  }
) {
  const { beach, ownerProfile, actorId, actorName, actorRole, cancelledByAdmin } = options;
  const now = new Date().toISOString();
  const beachName = beach.name || 'Beach listing';

  if (ownerProfile?.id) {
    await updateOwnerBeachMeta(
      adminClient,
      ownerProfile.id,
      beach.id,
      {
        deletedat: null,
        purgeafter: null,
        deletedby: null,
        deletedbyname: null,
        deletereason: null,
        deletesource: null,
        deletionrequeststatus: null,
        deletionrequestedat: null,
        deletionscheduledfor: null,
        deletionrequestreason: null,
      },
      options.ownerAuthUser
    );
  }

  await tryUpdateBeachColumns(
    adminClient,
    beach.id,
    {
      deletionrequeststatus: null,
      deletionrequestedat: null,
      deletionscheduledfor: null,
      deletionrequestreason: null,
      updatedat: now,
    },
    { updatedat: now }
  );

  if (ownerProfile?.id) {
    await insertAccountNotification(adminClient, {
      userid: ownerProfile.id,
      type: 'accountstatus',
      title: 'Beach deletion request cancelled',
      message: cancelledByAdmin
        ? `An administrator cancelled the pending deletion request for "${beachName}". Your beach listing remains active.`
        : `You cancelled your deletion request for "${beachName}". Your beach listing will remain active.`,
      actionurl: '/owner/account',
    }).catch(() => {});
  }

  await tryWriteSystemAuditEvent(adminClient, {
    actorId,
    actorName,
    actorRole,
    targetId: beach.id,
    targetName: beachName,
    targetRole: 'beach_listing',
    action: 'beach_deletion_cancelled',
    description: cancelledByAdmin
      ? `Administrator cancelled the pending beach deletion request for "${beachName}".`
      : `Beach owner cancelled their pending beach deletion request for "${beachName}".`,
    module: 'beach_management',
    result: 'success',
  });

  const ownerEmail = ownerProfile?.email || options.ownerAuthUser?.email || beach.contactemail || '';
  if (ownerEmail && cancelledByAdmin) {
    await trySendAccountLifecycleEmail({
      to: ownerEmail,
      name: ownerProfile?.fullname || 'Beach Owner',
      subject: `Deletion request for ${beachName} was cancelled`,
      heading: 'Beach Deletion Request Cancelled',
      bodyLines: [
        `An administrator cancelled the pending deletion request for "${beachName}". Your beach listing remains active.`,
      ],
    });
  }
}

export async function softDeleteBeach(
  adminClient: AdminClient,
  options: {
    beach: TargetBeachRecord;
    actorId: string | null;
    actorName: string;
    actorRole: string;
    reason?: string | null;
    source: BeachDeleteSource;
    skipOwnerId?: string | null;
  }
) {
  const { beach, actorId, actorName, actorRole, source } = options;
  const now = new Date().toISOString();
  const purgeAfter = addDaysIso(now, BEACH_DELETE_RETENTION_DAYS);
  const beachName = beach.name || 'Beach listing';
  const cleanReason =
    options.reason?.trim() ||
    (source === 'owner_request'
      ? `Beach owner deletion request for "${beachName}" completed 7-day processing period.`
      : `Beach "${beachName}" deleted by administrator (stored for 30 days before permanent removal).`);

  // 1. Update beaches row (status = suspended so hidden publicly + optional retention columns)
  await tryUpdateBeachColumns(
    adminClient,
    beach.id,
    {
      status: 'suspended',
      deletedat: now,
      purgeafter: purgeAfter,
      deletedby: actorId,
      deletereason: cleanReason,
      deletesource: source,
      deletionrequeststatus: null,
      deletionrequestedat: null,
      deletionscheduledfor: null,
      deletionrequestreason: null,
      updatedat: now,
    },
    {
      status: 'suspended',
      updatedat: now,
    }
  );

  // 2. Sync linked owner account (if present and not an admin / current admin)
  const ownerProfile = await resolveBeachOwnerProfile(adminClient, beach);
  let ownerSoftDeleted = false;
  if (
    ownerProfile &&
    ownerProfile.role !== 'admin' &&
    ownerProfile.id !== options.skipOwnerId
  ) {
    const { data: ownerAuthData } = await adminClient.auth.admin.getUserById(ownerProfile.id);
    const updatedAppMeta = await updateOwnerBeachMeta(
      adminClient,
      ownerProfile.id,
      beach.id,
      {
        deletedat: now,
        purgeafter: purgeAfter,
        deletedby: actorId,
        deletedbyname: actorName,
        deletereason: cleanReason,
        deletesource: source,
        deletionrequeststatus: null,
        deletionrequestedat: null,
        deletionscheduledfor: null,
        deletionrequestreason: null,
      },
      ownerAuthData?.user || null
    );

    try {
      await softDeleteAccount(adminClient, {
        target: ownerProfile,
        authUser: ownerAuthData?.user
          ? { ...ownerAuthData.user, app_metadata: updatedAppMeta }
          : { app_metadata: updatedAppMeta, email: ownerProfile.email },
        actorId,
        actorName,
        actorRole,
        reason: cleanReason,
        source: source === 'owner_request' ? 'user_request' : 'admin',
      });
      ownerSoftDeleted = true;
    } catch (ownerErr) {
      console.warn('Could not soft-delete linked beach owner account:', ownerErr);
    }
  }

  invalidateBeachesCache();
  revalidatePath('/', 'layout');
  revalidatePath('/map');

  await tryWriteSystemAuditEvent(adminClient, {
    actorId,
    actorName,
    actorRole,
    targetId: beach.id,
    targetName: beachName,
    targetRole: 'beach_listing',
    action: 'beach_deleted',
    description:
      source === 'owner_request'
        ? `Beach "${beachName}" moved to 30-day deleted archive after owner deletion request (permanent removal on ${formatReadableDate(purgeAfter)}).`
        : `Administrator deleted "${beachName}". Stored for ${BEACH_DELETE_RETENTION_DAYS} days until ${formatReadableDate(purgeAfter)} for possible restoration.`,
    module: 'beach_management',
    result: 'success',
  });

  return {
    deletedat: now,
    purgeafter: purgeAfter,
    deletedby: actorId,
    deleted_by_name: actorName,
    deletereason: cleanReason,
    deletesource: source,
    ownerSoftDeleted,
  };
}

export async function restoreDeletedBeach(
  adminClient: AdminClient,
  options: {
    beach: TargetBeachRecord;
    adminId: string;
    adminName: string;
  }
) {
  const { beach, adminId, adminName } = options;
  const now = new Date().toISOString();
  const beachName = beach.name || 'Beach listing';

  await tryUpdateBeachColumns(
    adminClient,
    beach.id,
    {
      status: 'active',
      deletedat: null,
      purgeafter: null,
      deletedby: null,
      deletereason: null,
      deletesource: null,
      deletionrequeststatus: null,
      deletionrequestedat: null,
      deletionscheduledfor: null,
      deletionrequestreason: null,
      updatedat: now,
    },
    {
      status: 'active',
      updatedat: now,
    }
  );

  const ownerProfile = await resolveBeachOwnerProfile(adminClient, beach);
  let ownerRestored = false;
  if (ownerProfile && ownerProfile.role !== 'admin') {
    const { data: ownerAuthData } = await adminClient.auth.admin.getUserById(ownerProfile.id);
    const updatedAppMeta = await updateOwnerBeachMeta(
      adminClient,
      ownerProfile.id,
      beach.id,
      null,
      ownerAuthData?.user || null
    );
    const ownerWasDeleted = Boolean(updatedAppMeta.deletedat);
    if (ownerWasDeleted) {
      try {
        await restoreDeletedAccount(adminClient, {
          target: ownerProfile,
          authUser: ownerAuthData?.user
            ? { ...ownerAuthData.user, app_metadata: updatedAppMeta }
            : { app_metadata: updatedAppMeta, email: ownerProfile.email },
          adminId,
          adminName,
        });
        ownerRestored = true;
      } catch (err) {
        console.warn('Could not restore linked beach owner account:', err);
      }
    } else {
      await insertAccountNotification(adminClient, {
        userid: ownerProfile.id,
        type: 'accountstatus',
        title: 'Beach listing restored',
        message: `Your beach listing "${beachName}" has been restored by an administrator and is active again.`,
        actionurl: '/owner/account',
      }).catch(() => {});
    }
  }

  invalidateBeachesCache();
  revalidatePath('/', 'layout');
  revalidatePath('/map');

  await tryWriteSystemAuditEvent(adminClient, {
    actorId: adminId,
    actorName: adminName,
    actorRole: 'admin',
    targetId: beach.id,
    targetName: beachName,
    targetRole: 'beach_listing',
    action: 'beach_restored',
    description: `Administrator restored "${beachName}" from the 30-day deleted beaches archive.`,
    module: 'beach_management',
    result: 'success',
  });

  return { ownerRestored };
}

export async function permanentlyDeleteBeach(
  adminClient: AdminClient,
  options: {
    beach: TargetBeachRecord;
    actorId: string | null;
    actorName: string;
    actorRole: string;
    reason?: string | null;
    skipOwnerId?: string | null;
  }
) {
  const { beach, actorId, actorName, actorRole } = options;
  const beachName = beach.name || 'Beach listing';
  const ownerProfile = await resolveBeachOwnerProfile(adminClient, beach);

  const childTables = [
    'reviewreports',
    'beachreviews',
    'beachactivities',
    'facilities',
    'externallinks',
    'cottages',
    'beachposts',
    'tourrequests',
    'coordinaterequests',
    'weathersnapshots',
    'beachinfo',
  ] as const;
  await Promise.allSettled(
    childTables.map((table) =>
      (adminClient.from(table) as any).delete().eq('beachid', beach.id)
    )
  );

  const { error: deleteBeachError } = await (adminClient.from('beaches') as any)
    .delete()
    .eq('id', beach.id);
  if (deleteBeachError) throw deleteBeachError;

  let ownerDeleted = false;
  if (
    ownerProfile &&
    ownerProfile.role !== 'admin' &&
    ownerProfile.id !== options.skipOwnerId
  ) {
    // Check if the owner still owns any other beaches before permanently deleting their account
    const { data: remainingBeaches } = await (adminClient.from('beaches') as any)
      .select('id')
      .eq('ownerid', ownerProfile.id);
    if (!Array.isArray(remainingBeaches) || remainingBeaches.length === 0) {
      try {
        await permanentlyDeleteAccount(adminClient, {
          target: ownerProfile,
          actorId,
          actorName,
          actorRole,
          reason: `Linked beach owner account permanently deleted alongside "${beachName}".`,
        });
        ownerDeleted = true;
      } catch (err) {
        console.warn('Could not permanently delete linked owner account:', err);
      }
    } else {
      await updateOwnerBeachMeta(adminClient, ownerProfile.id, beach.id, null).catch(() => {});
    }
  }

  if (beach.name) {
    await (adminClient.from('ownerapplications') as any)
      .delete()
      .ilike('beachname', beach.name.trim());
  }

  invalidateBeachesCache();
  revalidatePath('/', 'layout');
  revalidatePath('/map');

  await tryWriteSystemAuditEvent(adminClient, {
    actorId,
    actorName,
    actorRole,
    targetId: beach.id,
    targetName: beachName,
    targetRole: 'beach_listing',
    action: 'beach_permanently_deleted',
    description:
      options.reason ||
      `Beach "${beachName}" was permanently deleted.`,
    module: 'beach_management',
    result: 'success',
  });

  return { ownerDeleted };
}

/**
 * Automatically processes:
 * 1. Beach deletion requests whose 7-day processing window has elapsed -> moves to 30-day deleted archive.
 * 2. Soft-deleted beaches whose 30-day retention window has elapsed -> permanently purges them.
 */
export async function processScheduledBeachDeletions(
  adminClient: AdminClient,
  beaches: Array<TargetBeachRecord & Record<string, any>>,
  authUserById: Map<string, any>,
  orphanLogByBeachId: Map<string, BeachDeletionFallbackLog>
): Promise<{ transitionedToDeleted: number; permanentlyPurged: number; purgedIds: Set<string> }> {
  let transitionedToDeleted = 0;
  let permanentlyPurged = 0;
  const purgedIds = new Set<string>();
  const nowMs = Date.now();

  for (const beach of beaches) {
    if (!beach.id) continue;
    const ownerAuth = beach.ownerid ? authUserById.get(beach.ownerid) : null;
    const fallbackLog = orphanLogByBeachId.get(beach.id) || null;
    const state = resolveBeachDeletionState(beach, ownerAuth, fallbackLog, nowMs);

    if (state.purgeDue) {
      try {
        await permanentlyDeleteBeach(adminClient, {
          beach,
          actorId: null,
          actorName: 'System',
          actorRole: 'admin',
          reason: `Beach "${beach.name || beach.id}" permanently purged after ${BEACH_DELETE_RETENTION_DAYS}-day retention period expired.`,
        });
        purgedIds.add(beach.id);
        permanentlyPurged += 1;
      } catch (err) {
        console.warn(`Could not auto-purge expired deleted beach ${beach.id}:`, err);
      }
      continue;
    }

    if (state.deletionRequestDue) {
      try {
        const result = await softDeleteBeach(adminClient, {
          beach,
          actorId: beach.ownerid || null,
          actorName: 'Beach Owner',
          actorRole: 'beach_owner',
          reason:
            state.deletionRequestReason ||
            `Owner-requested deletion for "${beach.name || 'beach'}" completed 7-day processing period.`,
          source: 'owner_request',
        });
        beach.status = 'suspended';
        beach.deletedat = result.deletedat;
        beach.purgeafter = result.purgeafter;
        beach.deletedby = result.deletedby;
        beach.deletedbyname = result.deleted_by_name;
        beach.deletereason = result.deletereason;
        beach.deletesource = result.deletesource;
        beach.deletionrequeststatus = null;
        beach.deletionrequestedat = null;
        beach.deletionscheduledfor = null;
        beach.deletionrequestreason = null;

        if (ownerAuth) {
          const prevMap =
            ownerAuth.app_metadata?.beachdeletions &&
            typeof ownerAuth.app_metadata.beachdeletions === 'object'
              ? { ...ownerAuth.app_metadata.beachdeletions }
              : {};
          prevMap[beach.id] = {
            deletedat: result.deletedat,
            purgeafter: result.purgeafter,
            deletedby: result.deletedby,
            deletedbyname: result.deleted_by_name,
            deletereason: result.deletereason,
            deletesource: result.deletesource,
            deletionrequeststatus: null,
            deletionrequestedat: null,
            deletionscheduledfor: null,
            deletionrequestreason: null,
          };
          ownerAuth.app_metadata = {
            ...(ownerAuth.app_metadata || {}),
            beachdeletions: prevMap,
            accountstatus: 'suspended',
            status: 'suspended',
            deletedat: result.deletedat,
            purgeafter: result.purgeafter,
          };
        }
        transitionedToDeleted += 1;
      } catch (err) {
        console.warn(`Could not transition expired 7-day beach deletion request ${beach.id}:`, err);
      }
    }
  }

  return { transitionedToDeleted, permanentlyPurged, purgedIds };
}
