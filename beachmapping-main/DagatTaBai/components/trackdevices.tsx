'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { showToast } from '@/components/ui/feedback-toasts';
import { getDeviceLogoutChannelName, getOrCreateDeviceId } from '@/lib/client/device';
import { signOutAndClearClientState } from '@/lib/client/logout';

const PENDING_TOAST_KEY = 'dtb:pending-toast';

function isDedicatedAuthPage(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === '/admin/login' ||
    pathname === '/owner/login' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password'
  );
}

async function detectClientLocation(): Promise<string | null> {
  if (typeof window === 'undefined' || !navigator?.geolocation) return null;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 4000);
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${coords.latitude}&lon=${coords.longitude}&format=json`,
            { signal: controller.signal }
          );
          window.clearTimeout(timeoutId);
          if (!res.ok) {
            resolve(null);
            return;
          }
          const result = await res.json();
          const address = result.address || {};
          const town =
            address.town ||
            address.municipality ||
            address.city ||
            address.village ||
            address.county;
          const region = address.state || address.region;
          const detected = [town, region].filter(Boolean).join(', ');
          resolve(detected || null);
        } catch {
          resolve(null);
        }
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 3500, maximumAge: 600000 }
    );
  });
}

export function LoginDeviceTracker() {
  const pathname = usePathname();

  useEffect(() => {
    // Always keep the device cookie synced so login/session requests can identify this device.
    getOrCreateDeviceId();
  }, []);

  useEffect(() => {
    if (isDedicatedAuthPage(pathname)) return;

    const supabase = createClient();
    const trackedUsers = new Set<string>();
    let cancelled = false;
    let activeUserId: string | null = null;
    let voluntaryLogout = false;
    let handlingRevocation = false;
    let lastSessionCheckAt = 0;
    let revocationChannel: ReturnType<typeof supabase.channel> | null = null;

    const cleanupRevocationChannel = () => {
      if (revocationChannel) {
        try {
          void supabase.removeChannel(revocationChannel);
        } catch {
          // Ignore cleanup errors
        }
        revocationChannel = null;
      }
    };

    const forceSignOutThisDevice = async (userId: string) => {
      if (cancelled || voluntaryLogout || handlingRevocation) return;
      handlingRevocation = true;
      activeUserId = null;
      cleanupRevocationChannel();
      try {
        await signOutAndClearClientState(userId);
      } catch {
        // Best-effort local cleanup
      }
      try {
        window.sessionStorage.setItem(PENDING_TOAST_KEY, 'This device was signed out.');
      } catch {
        // Ignore sessionStorage restrictions
      }
      window.location.replace('/login');
    };

    const verifyActiveSession = async (force = false) => {
      const userId = activeUserId;
      if (!userId || cancelled || voluntaryLogout || handlingRevocation) return;
      const now = Date.now();
      if (!force && now - lastSessionCheckAt < 4000) return;
      lastSessionCheckAt = now;

      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        if (!response.ok || cancelled || voluntaryLogout || activeUserId !== userId) return;
        const result = await response.json().catch(() => null);
        if (!result?.user) {
          await forceSignOutThisDevice(userId);
        }
      } catch {
        // Ignore transient network failures
      }
    };

    const subscribeToDeviceRevocation = (userId: string) => {
      if (activeUserId === userId && revocationChannel) return;
      cleanupRevocationChannel();
      activeUserId = userId;
      voluntaryLogout = false;

      const myDeviceId = getOrCreateDeviceId();
      revocationChannel = supabase
        .channel(getDeviceLogoutChannelName(userId))
        .on('broadcast', { event: 'device_revoked' }, (msg) => {
          const payload = (msg?.payload || {}) as { deviceId?: string | null; allDevices?: boolean };
          if (payload.allDevices || !payload.deviceId || payload.deviceId === myDeviceId) {
            void verifyActiveSession(true);
          }
        })
        .subscribe();
    };

    const waitForServerSession = async (userId: string) => {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        if (cancelled) return false;
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        if (response.ok) {
          const result = await response.json();
          if (result.user?.id === userId) return true;
        }

        if (attempt < 5) {
          await new Promise((resolve) => window.setTimeout(resolve, 500));
        }
      }

      return false;
    };

    const trackLogin = async (userId: string) => {
      if (cancelled || isDedicatedAuthPage(window.location.pathname)) return;
      if (trackedUsers.has(userId)) {
        subscribeToDeviceRevocation(userId);
        return;
      }
      trackedUsers.add(userId);

      try {
        if (!(await waitForServerSession(userId))) {
          trackedUsers.delete(userId);
          return;
        }

        subscribeToDeviceRevocation(userId);

        const clientLocation = await detectClientLocation();
        if (cancelled || isDedicatedAuthPage(window.location.pathname)) {
          trackedUsers.delete(userId);
          return;
        }

        const response = await fetch('/api/auth/track-device', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceId: getOrCreateDeviceId(),
            location: clientLocation,
          }),
        });
        const result = await response.json().catch(() => null);
        if (response.status === 401) {
          trackedUsers.delete(userId);
          if (result?.code === 'DEVICE_SIGNED_OUT') {
            await forceSignOutThisDevice(userId);
          }
          return;
        }
        if (!response.ok) throw new Error(result?.error || 'Could not record this sign-in device.');

        if (result?.isNewLocation) {
          window.dispatchEvent(new Event('dtb_notifications_updated'));
          showToast(
            `Security Notice: New sign-in location detected (${result.newLocation}).`,
            'error'
          );
        }
      } catch (error: unknown) {
        trackedUsers.delete(userId);
        console.warn('Login device tracking skipped:', error);
      }
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        trackedUsers.clear();
        activeUserId = null;
        cleanupRevocationChannel();
        return;
      }
      if ((event === 'INITIAL_SESSION' || event === 'SIGNED_IN') && session?.user) {
        void trackLogin(session.user.id);
      }
    });

    const handleCompletedLogin = (event: Event) => {
      const { userId } = (event as CustomEvent<{ userId: string }>).detail;
      if (userId) void trackLogin(userId);
    };
    const handleCompletedLogout = () => {
      voluntaryLogout = true;
      activeUserId = null;
      trackedUsers.clear();
      cleanupRevocationChannel();
    };
    const handleFocusOrVisibility = () => {
      if (document.visibilityState === 'visible') {
        void verifyActiveSession(false);
      }
    };

    window.addEventListener('dtb_login_completed', handleCompletedLogin);
    window.addEventListener('dtb_logout_completed', handleCompletedLogout);
    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      cleanupRevocationChannel();
      window.removeEventListener('dtb_login_completed', handleCompletedLogin);
      window.removeEventListener('dtb_logout_completed', handleCompletedLogout);
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [pathname]);

  return null;
}
