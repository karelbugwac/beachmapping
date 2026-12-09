'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, Clock3, LogOut, Laptop, Smartphone, AlertTriangle, MoreVertical } from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { broadcastDeviceRevoked, getOrCreateDeviceId } from '@/lib/client/device';
import { VerifiedSanctuary, ShorelineMarker } from '@/components/ui/coastal-icons';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

interface NotificationItem {
  id: string;
  type: 'new_device_login' | 'new_location_login' | 'tour_status' | 'account_status' | 'accountstatus' | 'pin_reset';
  createdat: string;
  readat: string | null;
  response: 'confirmed' | 'unrecognized' | null;
  title?: string | null;
  message?: string | null;
  actionurl?: string | null;
  browser: string;
  platform: string;
  deviceid?: string | null;
  device_signed_out?: boolean;
  location?: string | null;
  previous_location?: string | null;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;
    const loadNotifications = async () => {
      try {
        const response = await fetch('/api/notifications', { cache: 'no-store' });
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load notifications.');
        if (isMounted) setNotifications(result.notifications);
      } catch (error: unknown) {
        if (isMounted) showToast(error instanceof Error ? error.message : 'Could not load notifications.', 'error');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadNotifications();
    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleAction = async (notification: NotificationItem, action: 'read' | 'unread' | 'confirmed' | 'unrecognized' | 'logout_device' | 'delete') => {
    setBusyId(notification.id);
    try {
      const response = await fetch(`/api/notifications/${notification.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const result = await response.json();
      if (action === 'delete') {
        if (result.success) {
          setNotifications((current) => current.filter((item) => item.id !== notification.id));
          window.dispatchEvent(new Event('dtb_notifications_updated'));
          showToast('Notification deleted.');
        }
      } else if (result.notification) {
        setNotifications((current) => current.map((item) => item.id === notification.id ? result.notification : item));
        window.dispatchEvent(new Event('dtb_notifications_updated'));
      }
      if (!response.ok) throw new Error(result.error || 'Could not update this notification.');
      if (action === 'confirmed') showToast('Activity confirmed as authorized.');
      if (action === 'unrecognized') showToast('Activity reported. Check your email for a password reset link.');
      if (action === 'logout_device') showToast('Signed out from this device successfully.');
      if (action === 'read') showToast('Notification marked as read.');
      if (action === 'unread') showToast('Notification marked as unread.');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not update this notification.', 'error');
    } finally {
      setBusyId(null);
      setMenuOpenId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const response = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read' }),
      });
      if (!response.ok) throw new Error('Could not mark all as read.');
      setNotifications((current) => current.map((item) => ({ ...item, readat: new Date().toISOString() })));
      window.dispatchEvent(new Event('dtb_notifications_updated'));
      showToast('All notifications marked as read.');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not mark all as read.', 'error');
    }
  };

  const handleMarkAllAsUnread = async () => {
    try {
      const response = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unread' }),
      });
      if (!response.ok) throw new Error('Could not mark all as unread.');
      setNotifications((current) => current.map((item) => ({ ...item, readat: null })));
      window.dispatchEvent(new Event('dtb_notifications_updated'));
      showToast('All notifications marked as unread.');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not mark all as unread.', 'error');
    }
  };

  const handleLogoutThisDevice = async (notification: NotificationItem) => {
    if (busyId === notification.id || signingOutAll) return;
    const currentDeviceId = getOrCreateDeviceId();
    const isSameDevice = Boolean(notification.deviceid && notification.deviceid === currentDeviceId);
    const deviceLabel = `${notification.browser} (${notification.platform})`;
    const confirmed = await confirmAction({
      title: 'Log out from this device',
      message: isSameDevice
        ? 'This will sign you out on this device. Your other signed-in devices will remain active.'
        : `This will sign out the session on ${deviceLabel}. Your other signed-in devices will remain active.`,
      confirmLabel: 'Log out this device',
      cancelLabel: 'Cancel',
      danger: true,
    });
    if (!confirmed) return;

    setBusyId(notification.id);
    try {
      const response = await fetch(`/api/notifications/${notification.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout_device', currentDeviceId }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || 'Could not sign out from this device.');
      }

      if (result?.notification) {
        setNotifications((current) =>
          current.map((item) => (item.id === notification.id ? result.notification : item))
        );
        window.dispatchEvent(new Event('dtb_notifications_updated'));
      }

      if (result?.loggedOutCurrentDevice) {
        await signOutAndClearClientState().catch(() => {});
        try {
          window.sessionStorage.setItem('dtb:pending-toast', 'Signed out from this device.');
        } catch {
          showToast('Signed out from this device.');
        }
        window.location.replace('/login');
        return;
      }

      if (result?.userId) {
        broadcastDeviceRevoked(result.userId, { deviceId: result.revokedDeviceId });
      }
      showToast(
        result?.deviceLabel
          ? `Signed out ${result.deviceLabel}.`
          : 'Signed out from this device successfully.'
      );
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : 'Could not sign out from this device.',
        'error'
      );
    } finally {
      setBusyId(null);
      setMenuOpenId(null);
    }
  };

  const handleLogoutAllDevices = async () => {
    if (signingOutAll) return;
    const confirmed = await confirmAction({
      title: 'Log out from all devices',
      message: 'This will sign you out on this device and every other browser or device where your account is logged in.',
      confirmLabel: 'Log out all devices',
    });
    if (!confirmed) return;

    setSigningOutAll(true);
    try {
      const response = await fetch('/api/auth/sign-out-all', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || 'Could not sign out from all devices.');
      }
      if (result?.userId) {
        broadcastDeviceRevoked(result.userId, { allDevices: true });
      }
      await signOutAndClearClientState().catch(() => {});
      showToast('Signed out from all devices.');
      window.location.replace('/login');
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : 'Could not sign out from all devices.',
        'error'
      );
      setSigningOutAll(false);
    }
  };

  const unreadCount = notifications.filter((item) => !item.readat).length;

  return (
    <main className="min-h-[70vh] bg-[var(--color-bg)] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">Notifications</h1>
            {unreadCount > 0 && (
              <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1 ui-feedback text-[var(--color-title)]">
                {unreadCount} unread
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="btn-secondary min-h-11"
              >
                Mark all as read
              </button>
            ) : (
              <button
                type="button"
                onClick={handleMarkAllAsUnread}
                className="btn-secondary min-h-11"
              >
                Mark all as unread
              </button>
            )}
            <button
              type="button"
              disabled={signingOutAll}
              onClick={() => void handleLogoutAllDevices()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 py-2 text-[length:var(--font-btn)] font-medium text-[var(--color-danger)] transition-colors disabled:cursor-wait disabled:opacity-60 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>{signingOutAll ? 'Signing out...' : 'Log out from all devices'}</span>
            </button>
          </div>
        </header>

        {loading ? (
          showSkeleton ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading notifications">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="ui-card container-box flex items-start gap-3">
                  <div className="skeleton h-10 w-10 shrink-0 !rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-4 w-1/3" />
                    <div className="skeleton h-3.5 w-3/4" />
                    <div className="skeleton h-3 w-28" />
                  </div>
                </div>
              ))}
            </div>
          ) : null
        ) : notifications.length === 0 ? (
          <section className="py-16 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] shadow-sm">
              <Bell className="h-7 w-7" />
            </span>
            <h2 className="mt-5 ui-card-title">You&apos;re all caught up</h2>
          </section>
        ) : (
          <div className="space-y-0">
            {notifications.map((notification, index) => {
              const isLocationAlert = notification.type === 'new_location_login';
              const isTourAlert = notification.type === 'tour_status';
              const isAccountAlert =
                notification.type === 'account_status' ||
                notification.type === 'accountstatus' ||
                notification.type === 'pin_reset';
              const isDeviceAlert = notification.type === 'new_device_login';
              const isMobilePlatform = notification.platform === 'Android' || notification.platform === 'iOS';
              const isLast = index === notifications.length - 1;
              return (
                <article
                  key={notification.id}
                  className={`py-5 transition-colors sm:py-6 px-3 rounded-xl ${
                    notification.readat ? '' : 'bg-[var(--color-surface)]'
                  } ${!isLast ? 'border-b border-[var(--color-border)]' : ''}`}
                >
                  <div className="flex items-start gap-4">
                    <span className="mt-0.5 flex shrink-0 items-center justify-center text-[var(--color-title)]">
                      {isAccountAlert
                        ? <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                        : isLocationAlert
                          ? <ShorelineMarker className="h-5 w-5" />
                          : isMobilePlatform
                            ? <Smartphone className="h-5 w-5" />
                            : <Laptop className="h-5 w-5" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="ui-card-title">
                          {isAccountAlert
                            ? notification.title || 'Account Update'
                            : isTourAlert
                              ? notification.title || 'Tour Update'
                              : isLocationAlert
                                ? 'New sign-in location detected'
                                : 'New sign-in detected'}
                        </h2>
                        <div className="flex items-center gap-2">
                          {!notification.readat && <span className="h-2.5 w-2.5 rounded-full bg-[var(--field-focus)]" aria-label="Unread" />}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setMenuOpenId(menuOpenId === notification.id ? null : notification.id)}
                              aria-label="Notification actions"
                              className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-title)] hover:bg-[var(--color-bg)] cursor-pointer"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                            {menuOpenId === notification.id && (
                              <div className="absolute right-0 top-full z-10 mt-1 w-36 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] py-1 shadow-lg">
                                {notification.readat ? (
                                  <button
                                    type="button"
                                    disabled={busyId === notification.id}
                                    onClick={() => void handleAction(notification, 'unread')}
                                    className="block w-full px-3 py-2 text-left text-[length:var(--font-button)] text-[var(--color-text)] hover:bg-[var(--color-bg)] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
                                  >
                                    Mark as unread
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === notification.id}
                                    onClick={() => void handleAction(notification, 'read')}
                                    className="block w-full px-3 py-2 text-left text-[length:var(--font-button)] text-[var(--color-text)] hover:bg-[var(--color-bg)] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
                                  >
                                    Mark as read
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyId === notification.id}
                                  onClick={() => void handleAction(notification, 'delete')}
                                  className="block w-full px-3 py-2 text-left text-[length:var(--font-button)] text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {isTourAlert || isAccountAlert ? (
                        <p className="mt-1 ui-card-body">{notification.message}</p>
                      ) : isLocationAlert ? (
                        <p className="mt-1 ui-card-body">
                          Your account was accessed from a new location: <strong className="font-semibold text-[var(--color-title)]">{notification.location}</strong>
                          {' '}via {notification.browser} on {notification.platform}.
                        </p>
                      ) : (
                        <p className="mt-1 ui-card-body">
                          Your account was accessed using <strong className="font-semibold text-[var(--color-title)]">{notification.browser}</strong> on <strong className="font-semibold text-[var(--color-title)]">{notification.platform}</strong>.
                        </p>
                      )}

                      <p className="mt-2 flex items-center gap-1.5 ui-feedback text-[var(--color-text-secondary)]">
                        <Clock3 className="h-3.5 w-3.5" />
                        <time dateTime={notification.createdat}>{formatDate(notification.createdat)}</time>
                      </p>

                      {isTourAlert || isAccountAlert ? (
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          {notification.actionurl && (
                            <Link
                              href={notification.actionurl}
                              className="btn-primary min-h-10"
                            >
                              {isAccountAlert ? 'View account status' : 'View tour'}
                            </Link>
                          )}
                          {!notification.readat && (
                            <button
                              type="button"
                              disabled={busyId === notification.id}
                              onClick={() => void handleAction(notification, 'read')}
                              className="btn-secondary min-h-10"
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      ) : notification.response === 'confirmed' ? (
                        <div className="mt-3 space-y-1.5">
                          <p className="inline-flex items-center gap-2 ui-feedback text-[var(--color-success)]">
                            <VerifiedSanctuary className="h-4 w-4" />
                            You confirmed this activity.
                          </p>
                          {notification.device_signed_out && (
                            <p className="flex items-center gap-2 ui-feedback text-[var(--color-text-secondary)]">
                              <LogOut className="h-3.5 w-3.5" />
                              This device was signed out.
                            </p>
                          )}
                        </div>
                      ) : notification.response === 'unrecognized' ? (
                        <div className="mt-3 space-y-3">
                          <p className="inline-flex items-center gap-2 ui-feedback text-[var(--color-danger)]">
                            <AlertTriangle className="h-4 w-4" />
                            You reported this activity as unrecognized.
                          </p>
                          {notification.device_signed_out ? (
                            <p className="flex items-center gap-2 ui-feedback text-[var(--color-text-secondary)]">
                              <LogOut className="h-3.5 w-3.5" />
                              This device was signed out.
                            </p>
                          ) : (isDeviceAlert || isLocationAlert) ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busyId === notification.id || signingOutAll}
                                onClick={() => void handleLogoutThisDevice(notification)}
                                className="btn-secondary min-h-10 disabled:cursor-wait disabled:opacity-60"
                              >
                                <LogOut className="h-3.5 w-3.5 inline-block mr-1" />
                                Log out from this device
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="mt-4 space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === notification.id}
                              onClick={() => void handleAction(notification, 'confirmed')}
                              className="btn-primary min-h-10 disabled:cursor-wait disabled:opacity-60"
                            >
                              This was me
                            </button>
                            <button
                              type="button"
                              disabled={busyId === notification.id}
                              onClick={() => void handleAction(notification, 'unrecognized')}
                              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3.5 py-2 text-[length:var(--font-button)] font-medium text-[var(--color-danger)] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
                            >
                              This wasn&apos;t me
                            </button>
                            {(isDeviceAlert || isLocationAlert) && !notification.device_signed_out && (
                              <button
                                type="button"
                                disabled={busyId === notification.id || signingOutAll}
                                onClick={() => void handleLogoutThisDevice(notification)}
                                className="btn-secondary min-h-10 disabled:cursor-wait disabled:opacity-60"
                              >
                                <LogOut className="h-3.5 w-3.5 inline-block mr-1" />
                                Log out from this device
                              </button>
                            )}
                          </div>
                          {notification.device_signed_out && (
                            <p className="flex items-center gap-2 ui-feedback text-[var(--color-text-secondary)]">
                              <LogOut className="h-3.5 w-3.5" />
                              This device was signed out.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
