import {
  ADMIN_DELETE_RETENTION_DAYS,
  USER_DELETION_PROCESS_DAYS,
  addDaysIso,
  getRemainingDays,
  type AuthMetadataLike,
} from '@/lib/utils/account-deletion';

export const BEACH_DELETE_RETENTION_DAYS = ADMIN_DELETE_RETENTION_DAYS;
export const BEACH_DELETION_PROCESS_DAYS = USER_DELETION_PROCESS_DAYS;

export type BeachDeleteSource = 'admin' | 'owner_request';

export interface BeachDeletionFields {
  id?: string | null;
  deletedat?: string | null;
  purgeafter?: string | null;
  deletedby?: string | null;
  deletedbyname?: string | null;
  deletereason?: string | null;
  deletesource?: string | null;
  deletionrequeststatus?: string | null;
  deletionrequestedat?: string | null;
  deletionscheduledfor?: string | null;
  deletionrequestreason?: string | null;
}

export interface BeachDeletionFallbackLog {
  action?: string | null;
  createdat?: string | null;
  actorid?: string | null;
  actorname?: string | null;
  description?: string | null;
}

export interface BeachDeletionState {
  isDeleted: boolean;
  deletedAt: string | null;
  purgeAfter: string | null;
  deletedBy: string | null;
  deletedByName: string | null;
  deleteReason: string | null;
  deleteSource: BeachDeleteSource | null;
  daysUntilPurge: number | null;
  purgeDue: boolean;
  hasPendingDeletionRequest: boolean;
  deletionRequestedAt: string | null;
  deletionScheduledFor: string | null;
  deletionRequestReason: string | null;
  daysUntilScheduledDeletion: number | null;
  deletionRequestDue: boolean;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function readOwnerBeachMetaEntry(
  beachId: string | null | undefined,
  ownerAuthUser?: AuthMetadataLike | null
): Record<string, unknown> | null {
  if (!beachId || !ownerAuthUser?.app_metadata) return null;
  const map = ownerAuthUser.app_metadata.beachdeletions;
  if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
  const entry = (map as Record<string, unknown>)[beachId];
  return entry && typeof entry === 'object' && !Array.isArray(entry)
    ? (entry as Record<string, unknown>)
    : null;
}

export function resolveBeachDeletionState(
  beach?: BeachDeletionFields | null,
  ownerAuthUser?: AuthMetadataLike | null,
  fallbackLog?: BeachDeletionFallbackLog | null,
  nowMs = Date.now()
): BeachDeletionState {
  const beachMeta = readOwnerBeachMetaEntry(beach?.id, ownerAuthUser);
  const ownerAppMeta = (ownerAuthUser?.app_metadata || {}) as Record<string, unknown>;

  // Priority:
  // 1. Per-beach metadata on owner's app_metadata (always written atomically via Auth Admin API)
  // 2. Dedicated columns on public.beaches (when migrated)
  // 3. Owner-level soft delete in app_metadata (when admin deleted the beach owner account from User Management)
  // 4. Latest systemlogs event fallback for unlinked beaches before SQL migration
  const hasBeachMetaDelete = Boolean(beachMeta && Object.prototype.hasOwnProperty.call(beachMeta, 'deletedat'));
  const hasColumnDelete = Boolean(beach && Object.prototype.hasOwnProperty.call(beach, 'deletedat') && readString(beach.deletedat));
  const ownerDeletedAt = readString(ownerAppMeta.deletedat);
  const fallbackIsDeleted = !hasBeachMetaDelete && !hasColumnDelete && !ownerDeletedAt && fallbackLog?.action === 'beach_deleted';

  let deletedAt: string | null = null;
  let purgeAfter: string | null = null;
  let deletedBy: string | null = null;
  let deletedByName: string | null = null;
  let deleteReason: string | null = null;
  let rawDeleteSource: string | null = null;

  if (hasBeachMetaDelete) {
    deletedAt = readString(beachMeta?.deletedat);
    purgeAfter = readString(beachMeta?.purgeafter);
    deletedBy = readString(beachMeta?.deletedby);
    deletedByName = readString(beachMeta?.deletedbyname);
    deleteReason = readString(beachMeta?.deletereason);
    rawDeleteSource = readString(beachMeta?.deletesource);
  } else if (hasColumnDelete) {
    deletedAt = readString(beach?.deletedat);
    purgeAfter = readString(beach?.purgeafter);
    deletedBy = readString(beach?.deletedby);
    deletedByName = readString(beach?.deletedbyname);
    deleteReason = readString(beach?.deletereason);
    rawDeleteSource = readString(beach?.deletesource);
  } else if (ownerDeletedAt) {
    deletedAt = ownerDeletedAt;
    purgeAfter = readString(ownerAppMeta.purgeafter);
    deletedBy = readString(ownerAppMeta.deletedby);
    deletedByName = readString(ownerAppMeta.deletedbyname);
    deleteReason = readString(ownerAppMeta.deletereason);
    const ownerSource = readString(ownerAppMeta.deletesource);
    rawDeleteSource = ownerSource === 'user_request' ? 'owner_request' : 'admin';
  } else if (fallbackIsDeleted) {
    deletedAt = readString(fallbackLog?.createdat);
    purgeAfter = deletedAt ? addDaysIso(deletedAt, BEACH_DELETE_RETENTION_DAYS) : null;
    deletedBy = readString(fallbackLog?.actorid);
    deletedByName = readString(fallbackLog?.actorname);
    deleteReason = readString(fallbackLog?.description);
    rawDeleteSource = 'admin';
  }

  const isDeleted = Boolean(deletedAt);
  if (isDeleted && !purgeAfter && deletedAt) {
    purgeAfter = addDaysIso(deletedAt, BEACH_DELETE_RETENTION_DAYS);
  }
  const deleteSource: BeachDeleteSource | null =
    rawDeleteSource === 'admin' || rawDeleteSource === 'owner_request'
      ? rawDeleteSource
      : isDeleted
        ? 'admin'
        : null;

  const purgeMs = purgeAfter ? Date.parse(purgeAfter) : NaN;
  const purgeDue = isDeleted && Number.isFinite(purgeMs) && purgeMs <= nowMs;
  const daysUntilPurge = isDeleted ? getRemainingDays(purgeAfter, nowMs) : null;

  // Pending 7-day beach deletion request (distinct from deleted state)
  const hasBeachMetaReq = Boolean(beachMeta && Object.prototype.hasOwnProperty.call(beachMeta, 'deletionrequeststatus'));
  const rawReqStatus = hasBeachMetaReq
    ? readString(beachMeta?.deletionrequeststatus)
    : readString(beach?.deletionrequeststatus);
  const deletionRequestedAt =
    !isDeleted && rawReqStatus === 'pending'
      ? (hasBeachMetaReq ? readString(beachMeta?.deletionrequestedat) : readString(beach?.deletionrequestedat))
      : null;
  const hasPendingDeletionRequest = !isDeleted && rawReqStatus === 'pending' && Boolean(deletionRequestedAt);
  const deletionScheduledFor = hasPendingDeletionRequest
    ? (hasBeachMetaReq ? readString(beachMeta?.deletionscheduledfor) : readString(beach?.deletionscheduledfor)) ||
      (deletionRequestedAt ? addDaysIso(deletionRequestedAt, BEACH_DELETION_PROCESS_DAYS) : null)
    : null;
  const deletionRequestReason = hasPendingDeletionRequest
    ? (hasBeachMetaReq ? readString(beachMeta?.deletionrequestreason) : readString(beach?.deletionrequestreason))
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

export function isBeachSoftDeleted(
  beach?: BeachDeletionFields | null,
  ownerAuthUser?: AuthMetadataLike | null,
  fallbackLog?: BeachDeletionFallbackLog | null
): boolean {
  return resolveBeachDeletionState(beach, ownerAuthUser, fallbackLog).isDeleted;
}
