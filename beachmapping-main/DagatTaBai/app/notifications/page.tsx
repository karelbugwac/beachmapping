'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, Check, Clock3, LogOut, Laptop, Smartphone, AlertTriangle, MoreVertical, ShieldCheck } from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import { SignOutAllDevicesButton } from '@/components/auth/signout';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { VerifiedSanctuary, ShorelineMarker } from '@/components/ui/coastal-icons';

interface NotificationItem {
  id: string;
  type: 'new_device_login' | 'new_location_login' | 'tour_status';
  createdat: string;
  readat: string | null;
  response: 'confirmed' | 'unrecognized' | null;
  title?: string | null;
  message?: string | null;
  actionurl?: string | null;
  browser: string;
  platform: string;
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
    <main className="min-h-[70vh] bg-white dark:bg-black px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold tracking-tight text-brand-navy-500 dark:text-white" style={{ fontFamily: 'var(--font-montserrat), sans-serif' }}>Notifications</h1>
            {unreadCount > 0 && (
              <span className="rounded-full bg-brand-navy-50 px-3 py-1.5 text-xs font-semibold text-brand-navy-500 dark:bg-brand-navy-900/60 dark:text-brand-teal-200">
                {unreadCount} unread
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="text-xs font-semibold text-brand-navy-600 hover:text-brand-navy-700 dark:text-brand-teal-200 dark:hover:text-brand-teal-100"
              >
                Mark all as read
              </button>
            ) : (
              <button
                type="button"
                onClick={handleMarkAllAsUnread}
                className="text-xs font-semibold text-brand-navy-600 hover:text-brand-navy-700 dark:text-brand-teal-200 dark:hover:text-brand-teal-100"
              >
                Mark all as unread
              </button>
            )}
            <button
              type="button"
              disabled={signingOutAll}
              onClick={() => void handleLogoutAllDevices()}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-wait disabled:opacity-60 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{signingOutAll ? 'Signing out...' : 'Log out from all devices'}</span>
            </button>
          </div>
        </header>

        <section className="mb-8 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-navy-500 dark:text-brand-teal-300" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Security</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
                Sign out everywhere if you no longer recognize a device.
              </p>
            </div>
          </div>
          <SignOutAllDevicesButton buttonLabel="Sign Out All Devices" />
        </section>


        {loading ? (
          <div className="flex min-h-64 items-center justify-center" aria-label="Loading notifications">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-brand-navy-500/20 border-t-brand-navy-500 dark:border-brand-teal-200/20 dark:border-t-brand-teal-200" />
          </div>
        ) : notifications.length === 0 ? (
          <section className="py-16 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-navy-500 text-white shadow-sm dark:bg-brand-navy-500">
              <Bell className="h-7 w-7" />
            </span>
            <h2 className="mt-5 text-lg font-semibold text-slate-900 dark:text-white">You&apos;re all caught up</h2>
          </section>
        ) : (
          <div className="space-y-0">
            {notifications.map((notification, index) => {
              const isLocationAlert = notification.type === 'new_location_login';
              const isTourAlert = notification.type === 'tour_status';
              const isDeviceAlert = notification.type === 'new_device_login';
              const isMobilePlatform = notification.platform === 'Android' || notification.platform === 'iOS';
              const isLast = index === notifications.length - 1;
              return (
                <article
                  key={notification.id}
                  className={`py-5 transition-colors sm:py-6 ${
                    notification.readat ? '' : 'bg-brand-navy-50/50 dark:bg-brand-navy-900/30'
                  } ${!isLast ? 'border-b border-slate-200 dark:border-neutral-800' : ''}`}
                >
                  <div className="flex items-start gap-4">
                    <span className="mt-0.5 flex shrink-0 items-center justify-center text-brand-navy-500 dark:text-brand-teal-300">
                      {isLocationAlert
                        ? <ShorelineMarker className="h-5 w-5" />
                        : isMobilePlatform
                          ? <Smartphone className="h-5 w-5" />
                          : <Laptop className="h-5 w-5" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                          {isTourAlert
                            ? notification.title || 'Tour Update'
                            : isLocationAlert
                              ? 'New sign-in location detected'
                              : 'New sign-in detected'}
                        </h2>
                        <div className="flex items-center gap-2">
                          {!notification.readat && <span className="h-2 w-2 rounded-full bg-brand-navy-600" aria-label="Unread" />}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setMenuOpenId(menuOpenId === notification.id ? null : notification.id)}
                              className="p-1 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                            {menuOpenId === notification.id && (
                              <div className="absolute right-0 top-full z-10 mt-1 w-32 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
                                {notification.readat ? (
                                  <button
                                    type="button"
                                    disabled={busyId === notification.id}
                                    onClick={() => void handleAction(notification, 'unread')}
                                    className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 dark:text-slate-300 dark:hover:bg-neutral-800"
                                  >
                                    Mark as unread
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === notification.id}
                                    onClick={() => void handleAction(notification, 'read')}
                                    className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 dark:text-slate-300 dark:hover:bg-neutral-800"
                                  >
                                    Mark as read
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyId === notification.id}
                                  onClick={() => void handleAction(notification, 'delete')}
                                  className="block w-full px-3 py-1.5 text-left text-xs text-rose-600 hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {isTourAlert ? (
                        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">{notification.message}</p>
                      ) : isLocationAlert ? (
                        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                          Your account was accessed from a new location: <strong className="font-semibold text-slate-800 dark:text-slate-100">{notification.location}</strong>
                          {' '}via {notification.browser} on {notification.platform}.
                        </p>
                      ) : (
                        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                          Your account was accessed using <strong className="font-semibold text-slate-800 dark:text-slate-100">{notification.browser}</strong> on <strong className="font-semibold text-slate-800 dark:text-slate-100">{notification.platform}</strong>.
                        </p>
                      )}

                      <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                        <Clock3 className="h-3 w-3" />
                        <time dateTime={notification.createdat}>{formatDate(notification.createdat)}</time>
                      </p>

                      {isTourAlert ? (
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          {notification.actionurl && (
                            <Link
                              href={notification.actionurl}
                              className="rounded-lg bg-brand-navy-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy-600"
                            >
                              View tour
                            </Link>
                          )}
                          {!notification.readat && (
                            <button
                              type="button"
                              disabled={busyId === notification.id}
                              onClick={() => void handleAction(notification, 'read')}
                              className="text-xs font-semibold text-brand-navy-600 underline dark:text-brand-teal-200"
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      ) : notification.response === 'confirmed' ? (
                        <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          <VerifiedSanctuary className="h-3.5 w-3.5" />
                          You confirmed this activity.
                        </p>
                      ) : notification.response === 'unrecognized' ? (
                        <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          You reported this activity as unrecognized.
                        </p>
                      ) : (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === notification.id}
                            onClick={() => void handleAction(notification, 'confirmed')}
                            className="rounded-lg bg-brand-navy-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-navy-600 disabled:cursor-wait disabled:opacity-60"
                          >
                            This was me
                          </button>
                          <button
                            type="button"
                            disabled={busyId === notification.id}
                            onClick={() => void handleAction(notification, 'unrecognized')}
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                          >
                            This wasn&apos;t me
                          </button>
                          {(isDeviceAlert || isLocationAlert) && (
                            <button
                              type="button"
                              disabled={signingOutAll}
                              onClick={() => void handleLogoutAllDevices()}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 dark:border-neutral-700 dark:text-slate-300 dark:hover:bg-neutral-800"
                            >
                              <LogOut className="h-3.5 w-3.5 inline-block mr-1" />
                              Log out from all devices
                            </button>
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
