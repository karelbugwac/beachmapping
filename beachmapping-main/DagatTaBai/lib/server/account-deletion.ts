/* eslint-disable @typescript-eslint/no-explicit-any */
import { revalidatePath } from 'next/cache';
import type { createAdminClient } from '@/lib/supabase/server';
import { invalidateBeachesCache } from '@/lib/db/beaches';
import { insertAccountNotification } from '@/lib/server/accountstatus';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';
import { trySendAccountLifecycleEmail } from '@/lib/services/adminAccountEmails';
import {
  ADMIN_DELETE_RETENTION_DAYS,
  USER_DELETION_PROCESS_DAYS,
  addDaysIso,
  resolveAccountDeletionState,
  type AccountDeleteSource,
  type ProfileDeletionFields,
} from '@/lib/utils/account-deletion';

type AdminClient = ReturnType<typeof createAdminClient>;

interface TargetAccountProfile extends ProfileDeletionFields {
  id: string;
  fullname?: string | null;
  email?: string | null;
  role?: string | null;
  accountstatus?: string | null;
}

function isOwnerRole(role: string | null | undefined): boolean {
  return role === 'beach_owner' || role === 'beach_manager';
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

async function tryUpdateProfileColumns(
  adminClient: AdminClient,
  userId: string,
  fullPayload: Record<string, any>,
  fallbackPayload: Record<string, any>
): Promise<boolean> {
  try {
    const { error } = await (adminClient.from('profiles') as any)
      .update(fullPayload)
      .eq('id', userId);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204') {
      const { error: fallbackError } = await (adminClient.from('profiles') as any)
        .update(fallbackPayload)
        .eq('id', userId);
      if (!fallbackError) return true;
      if (fallbackError.code !== '42883') {
        console.warn('Profile fallback update warning:', fallbackError.message);
      }
      return false;
    }
    if (error.code !== '42883') {
      console.warn('Profile update warning:', error.message);
    }
    return false;
  } catch (err) {
    console.warn('Profile update exception:', err);
    return false;
  }
}

async function tryInsertAdminLog(
  adminClient: AdminClient,
  entry: {
    adminid: string | null;
    targetuserid: string;
    fromstatus: string | null;
    tostatus: string | null;
    reason: string | null;
  }
) {
  try {
    const { error } = await (adminClient.from('adminlog') as any).insert({
      adminid: entry.adminid,
      targetuserid: entry.targetuserid,
      action: 'status_change',
      fromstatus: entry.fromstatus,
      tostatus: entry.tostatus,
      reason: entry.reason,
      reasontype: null,
    });
    if (error) {
      console.warn('Could not write to adminlog:', error.message);
    }
  } catch (err) {
    console.warn('adminlog insert warning:', err);
  }
}

export async function softDeleteAccount(
  adminClient: AdminClient,
  options: {
    target: TargetAccountProfile;
    authUser?: { app_metadata?: Record<string, any> | null; email?: string | null } | null;
    actorId: string | null;
    actorName: string;
    actorRole: string;
    reason?: string | null;
    source: AccountDeleteSource;
  }
) {
  const { target, actorId, actorName, actorRole, source } = options;
  const now = new Date().toISOString();
  const purgeAfter = addDaysIso(now, ADMIN_DELETE_RETENTION_DAYS);
  const cleanReason =
    options.reason?.trim() ||
    (source === 'user_request'
      ? 'User-requested account deletion completed 7-day processing period.'
      : 'Deleted by administrator (stored for 30 days before permanent removal).');
  const displayName = target.fullname || target.email || 'Account';
  const email = target.email || options.authUser?.email || '';
  const role = target.role || 'user';
  const owner = isOwnerRole(role);

  let previousBeachStatuses: Array<{ id: string; status: string }> = [];
  if (owner) {
    try {
      const { data: ownedBeaches } = await (adminClient.from('beaches') as any)
        .select('id, status')
        .eq('ownerid', target.id);
      if (Array.isArray(ownedBeaches) && ownedBeaches.length > 0) {
        previousBeachStatuses = ownedBeaches.map((b: any) => ({
          id: String(b.id),
          status: String(b.status || 'active'),
        }));
        await (adminClient.from('beaches') as any)
          .update({ status: 'suspended', updatedat: now })
          .eq('ownerid', target.id);
        invalidateBeachesCache();
        revalidatePath('/', 'layout');
        revalidatePath('/map');
      }
    } catch (beachErr) {
      console.warn('Could not hide owner beaches during soft delete:', beachErr);
    }
  }

  const existingAppMeta = (options.authUser?.app_metadata || {}) as Record<string, any>;
  const previousAccountStatus =
    typeof existingAppMeta.accountstatus === 'string'
      ? existingAppMeta.accountstatus
      : target.accountstatus || 'active';

  const { error: authError } = await adminClient.auth.admin.updateUserById(target.id, {
    ban_duration: 'none',
    app_metadata: {
      ...existingAppMeta,
      accountstatus: 'suspended',
      status: 'suspended',
      statusreason: cleanReason,
      statusreasontype: 'Account deleted',
      suspendeduntil: null,
      statuschangedby: actorId,
      statuschangedat: now,
      deletedat: now,
      purgeafter: purgeAfter,
      deletedby: actorId,
      deletedbyname: actorName,
      deletereason: cleanReason,
      deletesource: source,
      previousaccountstatus: previousAccountStatus,
      previousbeachstatuses: previousBeachStatuses,
      deletionrequeststatus: null,
      deletionrequestedat: null,
      deletionscheduledfor: null,
      deletionrequestreason: null,
    },
  });
  if (authError) throw authError;

  await tryUpdateProfileColumns(
    adminClient,
    target.id,
    {
      accountstatus: 'suspended',
      status: 'suspended',
      statusreason: cleanReason,
      suspensionreason: cleanReason,
      statusreasontype: null,
      suspendeduntil: null,
      suspensionendsat: null,
      suspendedat: now,
      statuschangedby: actorId,
      statuschangedat: now,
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
      accountstatus: 'suspended',
      status: 'suspended',
      statusreason: cleanReason,
      suspensionreason: cleanReason,
      suspendeduntil: null,
      suspensionendsat: null,
      suspendedat: now,
      statuschangedby: actorId,
      statuschangedat: now,
      updatedat: now,
    }
  );

  await tryInsertAdminLog(adminClient, {
    adminid: actorRole === 'admin' ? actorId : null,
    targetuserid: target.id,
    fromstatus: previousAccountStatus === 'under_review' || previousAccountStatus === 'suspended' ? previousAccountStatus : 'active',
    tostatus: 'suspended',
    reason: `Deleted (${ADMIN_DELETE_RETENTION_DAYS}-day retention until ${formatReadableDate(purgeAfter)}): ${cleanReason}`,
  });

  await tryWriteSystemAuditEvent(adminClient, {
    actorId,
    actorName,
    actorRole,
    targetId: target.id,
    targetName: displayName,
    targetRole: role,
    action: 'account_deleted',
    description:
      source === 'user_request'
        ? `Account for ${displayName} moved to 30-day deleted retention after user deletion request (permanent removal on ${formatReadableDate(purgeAfter)}).`
        : `Administrator deleted ${displayName} (${role}). Stored for 30 days until ${formatReadableDate(purgeAfter)} for possible restoration.`,
    module: 'user_management',
    result: 'success',
  });

  await insertAccountNotification(adminClient, {
    userid: target.id,
    type: 'accountstatus',
    title: 'Account scheduled for permanent deletion',
    message: `Your account has been deactivated and stored in our recovery archive for ${ADMIN_DELETE_RETENTION_DAYS} days (until ${formatReadableDate(purgeAfter)}). Contact an administrator before that date if you need it restored.`,
    actionurl: owner ? '/owner/account' : '/profile',
  }).catch(() => {});

  if (email) {
    await trySendAccountLifecycleEmail({
      to: email,
      name: displayName,
      subject: 'Your Dagat Ta Bai account has been deleted (30-day recovery window)',
      heading: 'Account Deleted — 30-Day Recovery Window',
      bodyLines: [
        `Your Dagat Ta Bai account has been removed from active use${owner ? ' and your beach listing has been hidden' : ''}.`,
        `Reason: ${cleanReason}`,
        `Your account data will be stored safely for ${ADMIN_DELETE_RETENTION_DAYS} days (until ${formatReadableDate(purgeAfter)}). An administrator can restore your account at any time before that date.`,
      ],
    });
  }

  return {
    deletedat: now,
    purgeafter: purgeAfter,
    deletedby: actorId,
    deleted_by_name: actorName,
    deletereason: cleanReason,
    deletesource: source,
  };
}

export async function restoreDeletedAccount(
  adminClient: AdminClient,
  options: {
    target: TargetAccountProfile;
    authUser?: { app_metadata?: Record<string, any> | null; email?: string | null } | null;
    adminId: string;
    adminName: string;
  }
) {
  const { target, adminId, adminName } = options;
  const now = new Date().toISOString();
  const displayName = target.fullname || target.email || 'Account';
  const email = target.email || options.authUser?.email || '';
  const role = target.role || 'user';
  const owner = isOwnerRole(role);

  const existingAppMeta = (options.authUser?.app_metadata || {}) as Record<string, any>;
  const savedBeaches = Array.isArray(existingAppMeta.previousbeachstatuses)
    ? (existingAppMeta.previousbeachstatuses as Array<{ id: string; status?: string }>)
    : [];

  const { error: authError } = await adminClient.auth.admin.updateUserById(target.id, {
    ban_duration: 'none',
    app_metadata: {
      ...existingAppMeta,
      accountstatus: 'active',
      status: 'active',
      statusreason: null,
      statusreasontype: null,
      suspendeduntil: null,
      statuschangedby: adminId,
      statuschangedat: now,
      deletedat: null,
      purgeafter: null,
      deletedby: null,
      deletedbyname: null,
      deletereason: null,
      deletesource: null,
      previousaccountstatus: null,
      previousbeachstatuses: null,
      deletionrequeststatus: null,
      deletionrequestedat: null,
      deletionscheduledfor: null,
      deletionrequestreason: null,
      beachdeletions: null,
    },
  });
  if (authError) throw authError;

  await tryUpdateProfileColumns(
    adminClient,
    target.id,
    {
      accountstatus: 'active',
      status: 'active',
      statusreason: null,
      suspensionreason: null,
      statusreasontype: null,
      suspendeduntil: null,
      suspensionendsat: null,
      suspendedat: null,
      statuschangedby: adminId,
      statuschangedat: now,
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
      accountstatus: 'active',
      status: 'active',
      statusreason: null,
      suspensionreason: null,
      statusreasontype: null,
      suspendeduntil: null,
      suspensionendsat: null,
      suspendedat: null,
      statuschangedby: adminId,
      statuschangedat: now,
      updatedat: now,
    }
  );

  if (owner) {
    try {
      const clearBeachDeletionFields = {
        deletedat: null,
        purgeafter: null,
        deletedby: null,
        deletereason: null,
        deletesource: null,
        deletionrequeststatus: null,
        deletionrequestedat: null,
        deletionscheduledfor: null,
        deletionrequestreason: null,
      };
      if (savedBeaches.length > 0) {
        for (const item of savedBeaches) {
          const restoredStatus = item.status === 'suspended' ? 'suspended' : 'active';
          const { error: extErr } = await (adminClient.from('beaches') as any)
            .update({ status: restoredStatus, ...clearBeachDeletionFields, updatedat: now })
            .eq('id', item.id);
          if (extErr && (extErr.code === '42703' || extErr.code === 'PGRST204')) {
            await (adminClient.from('beaches') as any)
              .update({ status: restoredStatus, updatedat: now })
              .eq('id', item.id);
          }
        }
      } else {
        const { error: extErr } = await (adminClient.from('beaches') as any)
          .update({ status: 'active', ...clearBeachDeletionFields, updatedat: now })
          .eq('ownerid', target.id);
        if (extErr && (extErr.code === '42703' || extErr.code === 'PGRST204')) {
          await (adminClient.from('beaches') as any)
            .update({ status: 'active', updatedat: now })
            .eq('ownerid', target.id);
        }
      }
      invalidateBeachesCache();
      revalidatePath('/', 'layout');
      revalidatePath('/map');
    } catch (beachErr) {
      console.warn('Could not restore owner beaches:', beachErr);
    }
  }

  await tryInsertAdminLog(adminClient, {
    adminid: adminId,
    targetuserid: target.id,
    fromstatus: 'suspended',
    tostatus: 'active',
    reason: 'Account restored by administrator from 30-day deleted archive.',
  });

  await tryWriteSystemAuditEvent(adminClient, {
    actorId: adminId,
    actorName: adminName,
    actorRole: 'admin',
    targetId: target.id,
    targetName: displayName,
    targetRole: role,
    action: 'account_restored',
    description: `Administrator restored ${displayName} (${role}) from deleted accounts.`,
    module: 'user_management',
    result: 'success',
  });

  await insertAccountNotification(adminClient, {
    userid: target.id,
    type: 'accountstatus',
    title: 'Account restored',
    message: owner
      ? 'Your beach owner account and listing have been restored by an administrator. You can sign in again.'
      : 'Your account has been restored by an administrator and is active again.',
    actionurl: owner ? '/owner/account' : '/profile',
  }).catch(() => {});

  if (email) {
    await trySendAccountLifecycleEmail({
      to: email,
      name: displayName,
      subject: 'Your Dagat Ta Bai account has been restored',
      heading: 'Account Restored',
      bodyLines: [
        'Good news! Your Dagat Ta Bai account has been restored by an administrator and is now active again.',
        owner
          ? 'Your beach listing has also been restored.'
          : 'You can now sign in and continue using Dagat Ta Bai.',
      ],
    });
  }
}

export async function permanentlyDeleteAccount(
  adminClient: AdminClient,
  options: {
    target: TargetAccountProfile;
    actorId: string | null;
    actorName: string;
    actorRole: string;
    reason?: string | null;
  }
) {
  const { target, actorId, actorName, actorRole } = options;
  const displayName = target.fullname || target.email || 'Account';
  const role = target.role || 'user';
  const owner = isOwnerRole(role);

  if (owner) {
    const { data: ownedBeaches } = await (adminClient.from('beaches') as any)
      .select('id')
      .eq('ownerid', target.id);
    const beachIds = Array.isArray(ownedBeaches) ? ownedBeaches.map((b: any) => b.id).filter(Boolean) : [];
    if (beachIds.length > 0) {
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
      ] as const;
      await Promise.allSettled(
        childTables.map((table) =>
          (adminClient.from(table) as any).delete().in('beachid', beachIds)
        )
      );
      await (adminClient.from('beaches') as any).delete().in('id', beachIds);
    }
  }

  await Promise.allSettled([
    (adminClient.from('ownerapplications') as any).delete().eq('applicantuserid', target.id),
    (adminClient.from('usernotifications') as any).delete().eq('userid', target.id),
    (adminClient.from('logindevices') as any).delete().eq('userid', target.id),
    (adminClient.from('beachreviews') as any).delete().eq('userid', target.id),
    (adminClient.from('platformreviews') as any).delete().eq('userid', target.id),
    (adminClient.from('adminlog') as any).delete().eq('targetuserid', target.id),
  ]);

  await (adminClient.from('profiles') as any).delete().eq('id', target.id);
  const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(target.id);
  if (deleteAuthError && !/not found/i.test(deleteAuthError.message || '')) {
    throw deleteAuthError;
  }

  if (owner) {
    invalidateBeachesCache();
    revalidatePath('/', 'layout');
    revalidatePath('/map');
  }

  await tryWriteSystemAuditEvent(adminClient, {
    actorId,
    actorName,
    actorRole,
    targetId: target.id,
    targetName: displayName,
    targetRole: role,
    action: 'account_permanently_deleted',
    description:
      options.reason ||
      `Account for ${displayName} (${role}) was permanently deleted.`,
    module: 'user_management',
    result: 'success',
  });
}

export async function requestUserAccountDeletion(
  adminClient: AdminClient,
  options: {
    userId: string;
    name: string;
    email: string;
    role: string;
    reason?: string | null;
    authUser?: { app_metadata?: Record<string, any> | null } | null;
  }
) {
  const now = new Date().toISOString();
  const scheduledFor = addDaysIso(now, USER_DELETION_PROCESS_DAYS);
  const cleanReason = options.reason?.trim() || null;
  const existingAppMeta = (options.authUser?.app_metadata || {}) as Record<string, any>;

  const { error: authError } = await adminClient.auth.admin.updateUserById(options.userId, {
    app_metadata: {
      ...existingAppMeta,
      deletionrequeststatus: 'pending',
      deletionrequestedat: now,
      deletionscheduledfor: scheduledFor,
      deletionrequestreason: cleanReason,
    },
  });
  if (authError) throw authError;

  await tryUpdateProfileColumns(
    adminClient,
    options.userId,
    {
      deletionrequeststatus: 'pending',
      deletionrequestedat: now,
      deletionscheduledfor: scheduledFor,
      deletionrequestreason: cleanReason,
      updatedat: now,
    },
    {
      updatedat: now,
    }
  );

  const scheduledDateText = formatReadableDate(scheduledFor);
  const actionUrl = isOwnerRole(options.role) ? '/owner/account' : '/profile';

  await insertAccountNotification(adminClient, {
    userid: options.userId,
    type: 'accountstatus',
    title: 'Account deletion request is on process',
    message: `Your account deletion request is currently on process for ${USER_DELETION_PROCESS_DAYS} days (scheduled on ${scheduledDateText}). You can cancel this request anytime before then in your account settings.`,
    actionurl: actionUrl,
  });

  await tryWriteSystemAuditEvent(adminClient, {
    actorId: options.userId,
    actorName: options.name || options.email,
    actorRole: options.role || 'user',
    targetId: options.userId,
    targetName: options.name || options.email,
    targetRole: options.role || 'user',
    action: 'account_deletion_requested',
    description: `User requested account deletion (${USER_DELETION_PROCESS_DAYS}-day processing until ${scheduledDateText}).`,
    module: 'user_management',
    result: 'success',
  });

  if (options.email) {
    await trySendAccountLifecycleEmail({
      to: options.email,
      name: options.name || 'User',
      subject: 'Your Dagat Ta Bai account deletion request is on process',
      heading: 'Account Deletion Request On Process (7 Days)',
      bodyLines: [
        `We received your request to delete your Dagat Ta Bai account. Your request is currently on process for ${USER_DELETION_PROCESS_DAYS} days and is scheduled for ${scheduledDateText}.`,
        'If you change your mind, you can cancel this request anytime within the 7-day period from your Profile settings.',
      ],
    });
  }

  return {
    status: 'pending' as const,
    requestedAt: now,
    scheduledFor,
    reason: cleanReason,
    daysRemaining: USER_DELETION_PROCESS_DAYS,
  };
}

export async function cancelUserDeletionRequest(
  adminClient: AdminClient,
  options: {
    target: TargetAccountProfile;
    authUser?: { app_metadata?: Record<string, any> | null; email?: string | null } | null;
    actorId: string;
    actorName: string;
    actorRole: string;
    cancelledByAdmin: boolean;
  }
) {
  const { target, actorId, actorName, actorRole, cancelledByAdmin } = options;
  const now = new Date().toISOString();
  const displayName = target.fullname || target.email || 'User';
  const email = target.email || options.authUser?.email || '';
  const role = target.role || 'user';
  const existingAppMeta = (options.authUser?.app_metadata || {}) as Record<string, any>;

  const { error: authError } = await adminClient.auth.admin.updateUserById(target.id, {
    app_metadata: {
      ...existingAppMeta,
      deletionrequeststatus: null,
      deletionrequestedat: null,
      deletionscheduledfor: null,
      deletionrequestreason: null,
    },
  });
  if (authError) throw authError;

  await tryUpdateProfileColumns(
    adminClient,
    target.id,
    {
      deletionrequeststatus: null,
      deletionrequestedat: null,
      deletionscheduledfor: null,
      deletionrequestreason: null,
      updatedat: now,
    },
    {
      updatedat: now,
    }
  );

  await insertAccountNotification(adminClient, {
    userid: target.id,
    type: 'accountstatus',
    title: 'Account deletion request cancelled',
    message: cancelledByAdmin
      ? 'An administrator cancelled your pending account deletion request. Your account remains active.'
      : 'You cancelled your account deletion request. Your account will remain active.',
    actionurl: isOwnerRole(role) ? '/owner/account' : '/profile',
  }).catch(() => {});

  await tryWriteSystemAuditEvent(adminClient, {
    actorId,
    actorName,
    actorRole,
    targetId: target.id,
    targetName: displayName,
    targetRole: role,
    action: 'account_deletion_cancelled',
    description: cancelledByAdmin
      ? `Administrator cancelled the pending deletion request for ${displayName}.`
      : `User cancelled their pending account deletion request.`,
    module: 'user_management',
    result: 'success',
  });

  if (email && cancelledByAdmin) {
    await trySendAccountLifecycleEmail({
      to: email,
      name: displayName,
      subject: 'Your Dagat Ta Bai account deletion request was cancelled',
      heading: 'Deletion Request Cancelled',
      bodyLines: [
        'An administrator has cancelled your pending account deletion request. Your account remains active.',
      ],
    });
  }
}

/**
 * Automatically processes:
 * 1. User deletion requests whose 7-day processing period has elapsed -> moves to 30-day deleted retention.
 * 2. Soft-deleted accounts whose 30-day retention period has elapsed -> permanently purges them.
 */
export async function processScheduledAccountDeletions(
  adminClient: AdminClient,
  profiles: Array<Record<string, any>>,
  authUserById: Map<string, any>
): Promise<{ transitionedToDeleted: number; permanentlyPurged: number; purgedIds: Set<string> }> {
  let transitionedToDeleted = 0;
  let permanentlyPurged = 0;
  const purgedIds = new Set<string>();
  const nowMs = Date.now();

  for (const rawProfile of profiles) {
    if (typeof rawProfile.id !== 'string' || !rawProfile.id || rawProfile.role === 'admin') continue;
    const profile: TargetAccountProfile & Record<string, any> = {
      ...rawProfile,
      id: rawProfile.id,
    };
    const authUser = authUserById.get(profile.id);
    const state = resolveAccountDeletionState(profile, authUser, nowMs);

    if (state.purgeDue) {
      try {
        await permanentlyDeleteAccount(adminClient, {
          target: profile,
          actorId: null,
          actorName: 'System',
          actorRole: 'admin',
          reason: `Account permanently purged after ${ADMIN_DELETE_RETENTION_DAYS}-day retention period expired.`,
        });
        purgedIds.add(profile.id);
        permanentlyPurged += 1;
      } catch (err) {
        console.warn(`Could not auto-purge expired deleted account ${profile.id}:`, err);
      }
      continue;
    }

    if (state.deletionRequestDue) {
      try {
        const result = await softDeleteAccount(adminClient, {
          target: profile,
          authUser,
          actorId: profile.id,
          actorName: profile.fullname || profile.email || 'User',
          actorRole: profile.role || 'user',
          reason: state.deletionRequestReason || 'User-requested account deletion completed 7-day processing period.',
          source: 'user_request',
        });
        // Keep in-memory authUser map updated for the current request
        if (authUser) {
          authUser.app_metadata = {
            ...(authUser.app_metadata || {}),
            accountstatus: 'suspended',
            status: 'suspended',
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
        }
        transitionedToDeleted += 1;
      } catch (err) {
        console.warn(`Could not transition expired 7-day deletion request ${profile.id}:`, err);
      }
    }
  }

  return { transitionedToDeleted, permanentlyPurged, purgedIds };
}
