export const ADMIN_DELETE_RETENTION_DAYS = 30;
export const USER_DELETION_PROCESS_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export type AccountDeleteSource = 'admin' | 'user_request';

export interface AccountDeletionState {
  isDeleted: boolean;
  deletedAt: string | null;
  purgeAfter: string | null;
  deletedBy: string | null;
  deletedByName: string | null;
  deleteReason: string | null;
  deleteSource: AccountDeleteSource | null;
  daysUntilPurge: number | null;
  purgeDue: boolean;
  hasPendingDeletionRequest: boolean;
  deletionRequestedAt: string | null;
  deletionScheduledFor: string | null;
  deletionRequestReason: string | null;
  daysUntilScheduledDeletion: number | null;
  deletionRequestDue: boolean;
}

export interface ProfileDeletionFields {
  deletedat?: string | null;
  purgeafter?: string | null;
  deletedby?: string | null;
  deletereason?: string | null;
  deletesource?: string | null;
  deletionrequestedat?: string | null;
  deletionscheduledfor?: string | null;
  deletionrequestreason?: string | null;
  deletionrequeststatus?: string | null;
}

export interface AuthMetadataLike {
  app_metadata?: Record<string, unknown> | null;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function addDaysIso(from: Date | string, days: number): string {
  const base = from instanceof Date ? from.getTime() : Date.parse(from);
  const safeBase = Number.isFinite(base) ? base : Date.now();
  return new Date(safeBase + days * DAY_MS).toISOString();
}

export function getRemainingDays(targetIso: string | null, nowMs = Date.now()): number | null {
  if (!targetIso) return null;
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return null;
  const diff = targetMs - nowMs;
  if (diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / DAY_MS));
}

export function resolveAccountDeletionState(
  profile?: ProfileDeletionFields | null,
  authUser?: AuthMetadataLike | null,
  nowMs = Date.now()
): AccountDeletionState {
  const appMeta = (authUser?.app_metadata || {}) as Record<string, unknown>;

  // app_metadata is always updated atomically via Supabase Auth Admin API even when profile columns/triggers lag.
  const hasAppDeleteFlag = Object.prototype.hasOwnProperty.call(appMeta, 'deletedat');
  const deletedAt = hasAppDeleteFlag
    ? readString(appMeta.deletedat)
    : readString(profile?.deletedat);

  const isDeleted = Boolean(deletedAt);
  const purgeAfter = isDeleted
    ? (hasAppDeleteFlag ? readString(appMeta.purgeafter) : readString(profile?.purgeafter)) ||
      (deletedAt ? addDaysIso(deletedAt, ADMIN_DELETE_RETENTION_DAYS) : null)
    : null;
  const deletedBy = isDeleted
    ? (hasAppDeleteFlag ? readString(appMeta.deletedby) : readString(profile?.deletedby))
    : null;
  const deletedByName = isDeleted
    ? readString(appMeta.deletedbyname)
    : null;
  const deleteReason = isDeleted
    ? (hasAppDeleteFlag ? readString(appMeta.deletereason) : readString(profile?.deletereason))
    : null;
  const rawDeleteSource = isDeleted
    ? (hasAppDeleteFlag ? readString(appMeta.deletesource) : readString(profile?.deletesource))
    : null;
  const deleteSource: AccountDeleteSource | null =
    rawDeleteSource === 'admin' || rawDeleteSource === 'user_request'
      ? rawDeleteSource
      : isDeleted
        ? 'admin'
        : null;

  const purgeMs = purgeAfter ? Date.parse(purgeAfter) : NaN;
  const purgeDue = isDeleted && Number.isFinite(purgeMs) && purgeMs <= nowMs;
  const daysUntilPurge = isDeleted ? getRemainingDays(purgeAfter, nowMs) : null;

  const hasAppReqFlag = Object.prototype.hasOwnProperty.call(appMeta, 'deletionrequeststatus');
  const rawReqStatus = hasAppReqFlag
    ? readString(appMeta.deletionrequeststatus)
    : readString(profile?.deletionrequeststatus);
  const deletionRequestedAt =
    !isDeleted && rawReqStatus === 'pending'
      ? (hasAppReqFlag ? readString(appMeta.deletionrequestedat) : readString(profile?.deletionrequestedat))
      : null;
  const hasPendingDeletionRequest = !isDeleted && rawReqStatus === 'pending' && Boolean(deletionRequestedAt);
  const deletionScheduledFor = hasPendingDeletionRequest
    ? (hasAppReqFlag ? readString(appMeta.deletionscheduledfor) : readString(profile?.deletionscheduledfor)) ||
      (deletionRequestedAt ? addDaysIso(deletionRequestedAt, USER_DELETION_PROCESS_DAYS) : null)
    : null;
  const deletionRequestReason = hasPendingDeletionRequest
    ? (hasAppReqFlag ? readString(appMeta.deletionrequestreason) : readString(profile?.deletionrequestreason))
    : null;

  const scheduledMs = deletionScheduledFor ? Date.parse(deletionScheduledFor) : NaN;
  const deletionRequestDue =
    hasPendingDeletionRequest && Number.isFinite(scheduledMs) && scheduledMs <= nowMs;
  const daysUntilScheduledDeletion = hasPendingDeletionRequest
    ? getRemainingDays(deletionScheduledFor, nowMs)
    : null;

  return {
    isDeleted,
    deletedAt,
    purgeAfter,
    deletedBy,
    deletedByName,
    deleteReason,
    deleteSource,
    daysUntilPurge,
    purgeDue,
    hasPendingDeletionRequest,
    deletionRequestedAt,
    deletionScheduledFor,
    deletionRequestReason,
    daysUntilScheduledDeletion,
    deletionRequestDue,
  };
}

export function isAccountSoftDeleted(
  profile?: ProfileDeletionFields | null,
  authUser?: AuthMetadataLike | null
): boolean {
  return resolveAccountDeletionState(profile, authUser).isDeleted;
}
