'use client';

import { createClient } from '@/lib/supabase/client';
import { generateUUID } from '@/lib/utils/uuid';

export const DEVICE_STORAGE_KEY = 'dtb_login_device_id';
export const DEVICE_COOKIE_NAME = 'dtb_device_id';

export function getDeviceLogoutChannelName(userId: string): string {
  return `dtb-device-logout:${userId}`;
}

export function broadcastDeviceRevoked(
  userId: string,
  payload: { deviceId?: string | null; allDevices?: boolean }
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const supabase = createClient();
    const channel = supabase.channel(getDeviceLogoutChannelName(userId));
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel
          .send({
            type: 'broadcast',
            event: 'device_revoked',
            payload: { ...payload, ts: Date.now() },
          })
          .finally(() => {
            window.setTimeout(() => {
              void supabase.removeChannel(channel);
            }, 300);
          });
      }
    });
  } catch {
    // Non-blocking realtime signal; server enforcement still kicks out revoked devices.
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readDeviceCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const parts = document.cookie ? document.cookie.split('; ') : [];
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex);
    if (key !== DEVICE_COOKIE_NAME) continue;
    const rawValue = decodeURIComponent(part.slice(eqIndex + 1));
    if (UUID_PATTERN.test(rawValue)) return rawValue;
  }
  return null;
}

export function syncDeviceIdCookie(deviceId: string): void {
  if (typeof document === 'undefined' || !UUID_PATTERN.test(deviceId)) return;
  const secureFlag = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${DEVICE_COOKIE_NAME}=${encodeURIComponent(deviceId)}; Path=/; Max-Age=31536000; SameSite=Lax${secureFlag}`;
}

export function getOrCreateDeviceId(): string {
  let savedId: string | null = null;
  try {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem(DEVICE_STORAGE_KEY);
      if (stored && UUID_PATTERN.test(stored)) {
        savedId = stored;
      }
    }
  } catch {
    // Ignore localStorage access restrictions
  }

  if (!savedId) {
    savedId = readDeviceCookie();
  }

  const deviceId = savedId || generateUUID();

  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
    }
  } catch {
    // Ignore localStorage access restrictions
  }

  syncDeviceIdCookie(deviceId);
  return deviceId;
}
