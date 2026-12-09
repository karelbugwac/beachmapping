import type { SupabaseClient } from '@supabase/supabase-js';

export const DEVICE_COOKIE_NAME = 'dtb_device_id';

export interface DeviceSessionRecord {
  sessionId: string | null;
  trackedAt: string;
  browser?: string;
  platform?: string;
}

export interface RevokedDeviceRecord {
  revokedAt: string;
  sessionId: string | null;
}

interface RevocationMetadata {
  device_sessions?: Record<string, DeviceSessionRecord>;
  revoked_sessions?: Record<string, string>;
  revoked_devices?: Record<string, RevokedDeviceRecord>;
  signed_out_notification_ids?: string[];
}

const MAX_DEVICE_SESSIONS = 25;
const MAX_REVOKED_ENTRIES = 30;
const MAX_SIGNED_OUT_NOTIFICATIONS = 50;

export function extractSessionIdFromJwt(accessToken?: string | null): string | null {
  const payload = decodeJwtPayload(accessToken);
  return typeof payload?.session_id === 'string' && payload.session_id.trim().length > 0
    ? payload.session_id.trim()
    : null;
}

export function extractSessionIssuedAtFromJwt(accessToken?: string | null): number | null {
  const payload = decodeJwtPayload(accessToken);
  return typeof payload?.iat === 'number' && Number.isFinite(payload.iat)
    ? payload.iat * 1000
    : null;
}

function decodeJwtPayload(accessToken?: string | null): Record<string, unknown> | null {
  if (!accessToken || typeof accessToken !== 'string') return null;
  const parts = accessToken.split('.');
  if (parts.length < 2) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as Record<string, unknown>;
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

function asRecord<T>(value: unknown): Record<string, T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return { ...(value as Record<string, T>) };
}

function pruneMapByTimestamp<T>(
  map: Record<string, T>,
  getTimestamp: (value: T) => string | undefined,
  maxEntries: number
): Record<string, T> {
  const entries = Object.entries(map);
  if (entries.length <= maxEntries) return map;
  entries.sort((a, b) => {
    const timeA = Date.parse(getTimestamp(a[1]) || '') || 0;
    const timeB = Date.parse(getTimestamp(b[1]) || '') || 0;
    return timeB - timeA;
  });
  return Object.fromEntries(entries.slice(0, maxEntries));
}

export function getSignedOutNotificationIds(
  authUser: { app_metadata?: Record<string, unknown> } | null | undefined
): Set<string> {
  const raw = authUser?.app_metadata?.signed_out_notification_ids;
  if (!Array.isArray(raw)) return new Set();
  return new Set(raw.filter((item): item is string => typeof item === 'string' && item.length > 0));
}

export function isCurrentSessionRevoked(
  authUser: { app_metadata?: Record<string, unknown> } | null | undefined,
  current: { sessionId?: string | null; deviceId?: string | null; sessionIssuedAt?: number | null }
): boolean {
  const appMeta = (authUser?.app_metadata || {}) as RevocationMetadata;
  const revokedSessions = asRecord<string>(appMeta.revoked_sessions);
  const revokedDevices = asRecord<RevokedDeviceRecord>(appMeta.revoked_devices);
  const deviceSessions = asRecord<DeviceSessionRecord>(appMeta.device_sessions);

  if (current.sessionId && typeof revokedSessions[current.sessionId] === 'string') {
    return true;
  }

  if (current.deviceId) {
    const revokedDevice = revokedDevices[current.deviceId];
    if (revokedDevice && typeof revokedDevice.revokedAt === 'string') {
      if (revokedDevice.sessionId && current.sessionId) {
        return revokedDevice.sessionId === current.sessionId;
      }

      // Legacy notification without stored sessionId: a different session id on the
      // same device means a fresh login happened after the revocation. Allow it only
      // when the token was issued after the revocation timestamp; the revoked session
      // keeps its original session_id across token refreshes, so it stays blocked.
      const deviceSession = deviceSessions[current.deviceId];
      const revokedMs = Date.parse(revokedDevice.revokedAt);
      if (
        deviceSession?.sessionId &&
        current.sessionId &&
        current.sessionId !== deviceSession.sessionId &&
        typeof current.sessionIssuedAt === 'number' &&
        Number.isFinite(current.sessionIssuedAt) &&
        Number.isFinite(revokedMs) &&
        current.sessionIssuedAt > revokedMs
      ) {
        return false;
      }
      const trackedMs = deviceSession?.trackedAt ? Date.parse(deviceSession.trackedAt) : NaN;
      if (Number.isFinite(revokedMs) && Number.isFinite(trackedMs) && trackedMs > revokedMs) {
        return false;
      }
      return true;
    }
  }

  return false;
}

export async function recordDeviceSession(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any, any, any>,
  userId: string,
  params: {
    deviceId?: string | null;
    sessionId?: string | null;
    browser?: string;
    platform?: string;
    clearLegacyRevocation?: boolean;
  }
): Promise<void> {
  if (!params.deviceId) return;

  try {
    const { data: authData } = await adminClient.auth.admin.getUserById(userId);
    const existingAppMeta = (authData?.user?.app_metadata || {}) as Record<string, unknown>;
    const deviceSessions = asRecord<DeviceSessionRecord>(existingAppMeta.device_sessions);
    const revokedDevices = asRecord<RevokedDeviceRecord>(existingAppMeta.revoked_devices);
    const revokedSessions = asRecord<string>(existingAppMeta.revoked_sessions);

    // Do not overwrite/clear if this exact session is already revoked
    if (params.sessionId && typeof revokedSessions[params.sessionId] === 'string') {
      return;
    }

    const now = new Date().toISOString();
    const existingRecord = deviceSessions[params.deviceId];
    deviceSessions[params.deviceId] = {
      sessionId: params.sessionId ?? existingRecord?.sessionId ?? null,
      trackedAt: now,
      browser: params.browser ?? existingRecord?.browser,
      platform: params.platform ?? existingRecord?.platform,
    };

    // If this device had an older revocation from a different session (or legacy revocation on fresh login), clear it
    const existingRevoked = revokedDevices[params.deviceId];
    if (
      existingRevoked &&
      ((params.clearLegacyRevocation && !existingRevoked.sessionId) ||
        (existingRevoked.sessionId && params.sessionId && existingRevoked.sessionId !== params.sessionId))
    ) {
      delete revokedDevices[params.deviceId];
    }

    await adminClient.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...existingAppMeta,
        device_sessions: pruneMapByTimestamp(deviceSessions, (entry) => entry.trackedAt, MAX_DEVICE_SESSIONS),
        revoked_devices: pruneMapByTimestamp(revokedDevices, (entry) => entry.revokedAt, MAX_REVOKED_ENTRIES),
      },
    });
  } catch (error) {
    console.warn('Could not record device session metadata:', error);
  }
}

export async function revokeDeviceSession(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any, any, any>,
  userId: string,
  params: {
    targetDeviceId?: string | null;
    targetSessionId?: string | null;
    notificationId?: string | null;
  }
): Promise<{ revokedDeviceId: string | null; revokedSessionId: string | null }> {
  const { data: authData } = await adminClient.auth.admin.getUserById(userId);
  const existingAppMeta = (authData?.user?.app_metadata || {}) as Record<string, unknown>;
  const deviceSessions = asRecord<DeviceSessionRecord>(existingAppMeta.device_sessions);
  const revokedSessions = asRecord<string>(existingAppMeta.revoked_sessions);
  const revokedDevices = asRecord<RevokedDeviceRecord>(existingAppMeta.revoked_devices);
  const existingSignedOutIds = Array.isArray(existingAppMeta.signed_out_notification_ids)
    ? existingAppMeta.signed_out_notification_ids.filter((item): item is string => typeof item === 'string')
    : [];

  const resolvedDeviceId = params.targetDeviceId || null;
  const resolvedSessionId =
    params.targetSessionId ||
    (resolvedDeviceId ? deviceSessions[resolvedDeviceId]?.sessionId || null : null);

  const now = new Date().toISOString();

  if (resolvedSessionId) {
    revokedSessions[resolvedSessionId] = now;
  }
  if (resolvedDeviceId) {
    revokedDevices[resolvedDeviceId] = {
      revokedAt: now,
      sessionId: resolvedSessionId,
    };
  }

  const nextSignedOutIds = params.notificationId
    ? [params.notificationId, ...existingSignedOutIds.filter((id) => id !== params.notificationId)].slice(
        0,
        MAX_SIGNED_OUT_NOTIFICATIONS
      )
    : existingSignedOutIds;

  await adminClient.auth.admin.updateUserById(userId, {
    app_metadata: {
      ...existingAppMeta,
      revoked_sessions: pruneMapByTimestamp(revokedSessions, (ts) => ts, MAX_REVOKED_ENTRIES),
      revoked_devices: pruneMapByTimestamp(revokedDevices, (entry) => entry.revokedAt, MAX_REVOKED_ENTRIES),
      signed_out_notification_ids: nextSignedOutIds,
    },
  });

  return {
    revokedDeviceId: resolvedDeviceId,
    revokedSessionId: resolvedSessionId,
  };
}

export async function clearAllDeviceSessionsMetadata(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: SupabaseClient<any, any, any>,
  userId: string
): Promise<void> {
  try {
    const { data: authData } = await adminClient.auth.admin.getUserById(userId);
    const existingAppMeta = (authData?.user?.app_metadata || {}) as Record<string, unknown>;
    await adminClient.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...existingAppMeta,
        device_sessions: {},
        revoked_devices: {},
      },
    });
  } catch (error) {
    console.warn('Could not clear device session metadata:', error);
  }
}
