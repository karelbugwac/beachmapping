'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  X,
  LogOut,
  Bell,
  Home,
  Compass,
  Map,
  CloudSun,
  Calendar,
  Store,
  ShieldCheck,
  Check,
  CircleAlert,
  ChevronRight,
  ChevronLeft,
  Laptop,
  Smartphone,
  MonitorSmartphone,
  MapPin,
} from 'lucide-react';
import { ThemeToggle } from '@/components/themetoggle';
import { BrandWordmark } from '@/components/ui/brand-wordmark';
import type { AuthUser } from '@/lib/db/auth';
import { publishAuthSession, updateAuthSessionUser } from '@/lib/client/session';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { broadcastDeviceRevoked, getOrCreateDeviceId } from '@/lib/client/device';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { showToast } from '@/components/ui/feedback-toasts';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

interface NavbarNotificationItem {
  id: string;
  type: 'new_device_login' | 'new_location_login' | 'tour_status' | string;
  title?: string | null;
  message?: string | null;
  browser?: string;
  platform?: string;
  location?: string | null;
  deviceid?: string | null;
  device_signed_out?: boolean;
  createdat: string;
  readat: string | null;
  response?: 'confirmed' | 'unrecognized' | null;
}

function getDisplayName(user: AuthUser): string {
  return user.fullname || user.email?.split('@')[0] || 'User';
}

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [notificationHoverOpen, setNotificationHoverOpen] = useState(false);
  const [notificationPinnedOpen, setNotificationPinnedOpen] = useState(false);
  const [showAllNotifications, setShowAllNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NavbarNotificationItem[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const showDelayedNotifications = useDelayedLoading(loadingNotifications, 300);
  const showDelayedAuth = useDelayedLoading(authLoading, 300);
  const [busyNotificationId, setBusyNotificationId] = useState<string | null>(null);
  const notificationContainerRef = useRef<HTMLDivElement | null>(null);
  const [weather, setWeather] = useState<{ temp: number; condition: string; icon: string } | null>(null);

  const pathname = usePathname();
  const router = useRouter();

  const isDedicatedPortal =
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/owner') ||
    pathname?.startsWith('/staff') ||
    pathname?.startsWith('/beaches/') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/403' ||
    pathname === '/500' ||
    pathname === '/503' ||
    pathname === '/unauthorized';

  const hasTransparentHero = pathname === '/';
  const isHomePage = pathname === '/home';
  const isTransparent = hasTransparentHero && !isScrolled;

  // Ultra-efficient passive scroll listener with RAF throttling to prevent long tasks
  useEffect(() => {
    let isTicking = false;
    const checkScroll = () => {
      const scrolled = window.scrollY > 35;
      setIsScrolled((prev) => (prev !== scrolled ? scrolled : prev));
      isTicking = false;
    };

    const handleScroll = () => {
      if (!isTicking) {
        isTicking = true;
        window.requestAnimationFrame(checkScroll);
      }
    };

    checkScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const infoLinks = [
    { id: 'about', label: 'About Us', shortLabel: 'About Us', href: '/about' },
    { id: 'feedback', label: 'Feedback', shortLabel: 'Feedback', href: '/feedback' },
    { id: 'community', label: 'Community Guidelines', shortLabel: 'Guidelines', href: '/community-guidelines' },
    { id: 'contact', label: 'Contact Us', shortLabel: 'Contact Us', href: '/contact' },
  ];

  // Map page has its own nav links
  const isMapPage = pathname === '/map';
  const isWeatherPage = pathname === '/weather';
  const isApplyStatusPage = pathname === '/apply/status';
  const isBeachProfilePage = pathname?.startsWith('/beaches/');
  const isSimplifiedNav = isMapPage || isWeatherPage || isApplyStatusPage || isBeachProfilePage;

  const mapLinks = [
    { id: 'map-weather', label: 'Weather Forecast', shortLabel: 'Weather', href: '/weather' },
    { id: 'map-interactive', label: 'Interactive Map', shortLabel: 'Map', href: '/map' },
  ];

  // Simplified nav pages show: Home, My application (if user), Weather, Map
  const visibleInfoLinks = isSimplifiedNav ? mapLinks : infoLinks;

  const desktopLinks = [
    { id: 'desk-home', label: 'Home', href: user ? '/home' : '/' },
    ...(user ? [{ id: 'desk-status', label: 'My application', href: '/apply/status' }] : []),
    ...visibleInfoLinks.map((link) => ({ id: `desk-${link.id}`, label: link.shortLabel, href: link.href })),
  ];

  const mobileDrawerLinks = [
    { id: 'mob-home', label: 'Home', href: user ? '/home' : '/' },
    ...(user ? [{ id: 'mob-status', label: 'My application', href: '/apply/status' }] : []),
    ...visibleInfoLinks.map((link) => ({ id: `mob-${link.id}`, label: link.label, href: link.href })),
  ];

  useEffect(() => {
    if (isDedicatedPortal) return;
    let isMounted = true;
    let authGeneration = 0;
    let authSubscription: { unsubscribe: () => void } | null = null;

    const checkSession = async () => {
      const requestGeneration = authGeneration;
      try {
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        const data = await res.json();
        if (!isMounted || requestGeneration !== authGeneration) return;
        const sessionUser = res.ok && data.user ? (data.user as AuthUser) : null;
        setUser(sessionUser);
        publishAuthSession(sessionUser);
      } catch {
        if (!isMounted || requestGeneration !== authGeneration) return;
        setUser(null);
        publishAuthSession(null);
      } finally {
        if (isMounted && requestGeneration === authGeneration) {
          setAuthLoading(false);
        }
      }
    };

    const loadWeather = async () => {
      try {
        const res = await fetch('/api/weather', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data?.current) {
            setWeather({
              temp: data.current.temp,
              condition: data.current.condition,
              icon: data.current.condition || 'sunny',
            });
          }
        }
      } catch {
        // Weather load failed, silently ignore
      }
    };

    void checkSession();
    void loadWeather();

    import('@/lib/supabase/client')
      .then(({ createClient }) => {
        if (!isMounted) return;
        const supabase = createClient();
        const { data } = supabase.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
            void checkSession();
          } else if (event === 'SIGNED_OUT') {
            if (isMounted) {
              authGeneration += 1;
              setUser(null);
              publishAuthSession(null);
              setUnreadNotifications(0);
              setAuthLoading(false);
            }
          }
        });
        authSubscription = data.subscription;
      })
      .catch(() => {});

    const handleLogout = () => {
      authGeneration += 1;
      setUser(null);
      publishAuthSession(null);
      setUnreadNotifications(0);
      setAuthLoading(false);
    };
    window.addEventListener('dtb_logout_completed', handleLogout);

    const handleUserUpdate = (event: Event) => {
      const detail = (event as CustomEvent<Partial<AuthUser>>).detail;
      if (detail && isMounted) {
        setUser((prev) => {
          if (!prev) return null;
          const updated = {
            ...prev,
            ...detail,
            fullname: detail.fullname !== undefined ? detail.fullname : prev.fullname,
            profileimageurl: detail.profileimageurl !== undefined ? detail.profileimageurl : prev.profileimageurl,
          };
          updateAuthSessionUser(() => updated);
          return updated;
        });
      }
    };
    const handleLoginCompleted = () => {
      void checkSession();
    };
    window.addEventListener('dtb_user_updated', handleUserUpdate);
    window.addEventListener('dtb_login_completed', handleLoginCompleted);

    return () => {
      isMounted = false;
      window.removeEventListener('dtb_logout_completed', handleLogout);
      authSubscription?.unsubscribe();
      window.removeEventListener('dtb_user_updated', handleUserUpdate);
      window.removeEventListener('dtb_login_completed', handleLoginCompleted);
    };
  }, [isDedicatedPortal]);

  useEffect(() => {
    if (!user || isDedicatedPortal) return;

    let isMounted = true;
    const refreshCount = async () => {
      try {
        const response = await fetch('/api/notifications', { cache: 'no-store' });
        if (response.status === 401) {
          if (isMounted) setUnreadNotifications(0);
          return;
        }
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(`Notification endpoint returned ${response.status} without a JSON response.`);
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load notification count.');
        if (isMounted) setUnreadNotifications(Number(result.unreadCount) || 0);
      } catch (error: unknown) {
        console.error('Could not refresh notification count:', error);
      }
    };

    const refreshOnUpdate = () => void refreshCount();
    void refreshCount();
    const intervalId = window.setInterval(refreshCount, 30_000);
    window.addEventListener('dtb_notifications_updated', refreshOnUpdate);
    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('dtb_notifications_updated', refreshOnUpdate);
    };
  }, [user, pathname, isDedicatedPortal]);

  const isNotificationOpen = notificationHoverOpen || notificationPinnedOpen;

  const loadNotifications = async (force = false) => {
    if (loadingNotifications || (!force && notifications.length > 0)) return;
    setLoadingNotifications(true);
    try {
      const response = await fetch('/api/notifications', { cache: 'no-store' });
      if (response.ok) {
        const result = await response.json();
        setNotifications(result.notifications || []);
        setUnreadNotifications(Number(result.unreadCount) || 0);
      }
    } catch (error) {
      console.error('Failed to load notifications:', error);
    } finally {
      setLoadingNotifications(false);
    }
  };

  const handleNotificationAction = async (
    notif: NavbarNotificationItem,
    action: 'read' | 'confirmed' | 'unrecognized'
  ) => {
    if (busyNotificationId === notif.id) return;
    if (action === 'read' && notif.readat) return;

    setBusyNotificationId(notif.id);
    try {
      const response = await fetch(`/api/notifications/${notif.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const result = await response.json();
      if (result.notification) {
        setNotifications((current) => {
          const updated = current.map((item) =>
            item.id === notif.id ? result.notification : item
          );
          setUnreadNotifications(updated.filter((item) => !item.readat).length);
          return updated;
        });
        window.dispatchEvent(new Event('dtb_notifications_updated'));
      }
    } catch (error) {
      console.error('Failed to update notification:', error);
    } finally {
      setBusyNotificationId(null);
    }
  };

  const handleLogoutNotificationDevice = async (notif: NavbarNotificationItem) => {
    if (busyNotificationId === notif.id) return;
    setNotificationHoverOpen(false);
    setNotificationPinnedOpen(false);

    const currentDeviceId = getOrCreateDeviceId();
    const isSameDevice = Boolean(notif.deviceid && notif.deviceid === currentDeviceId);
    const deviceLabel = `${notif.browser || 'Browser'} (${notif.platform || 'Unknown device'})`;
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

    setBusyNotificationId(notif.id);
    try {
      const response = await fetch(`/api/notifications/${notif.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout_device', currentDeviceId }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(result?.error || 'Could not sign out from this device.');
      }

      if (result?.notification) {
        setNotifications((current) => {
          const updated = current.map((item) =>
            item.id === notif.id ? result.notification : item
          );
          setUnreadNotifications(updated.filter((item) => !item.readat).length);
          return updated;
        });
        window.dispatchEvent(new Event('dtb_notifications_updated'));
      }

      if (result?.loggedOutCurrentDevice) {
        await signOutAndClearClientState(user?.id).catch(() => {});
        try {
          window.sessionStorage.setItem('dtb:pending-toast', 'Signed out from this device.');
        } catch {
          showToast('Signed out from this device.');
        }
        window.location.replace('/login');
        return;
      }

      const targetUserId = result?.userId || user?.id;
      if (targetUserId) {
        broadcastDeviceRevoked(targetUserId, { deviceId: result?.revokedDeviceId });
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
      setBusyNotificationId(null);
    }
  };

  useEffect(() => {
    if (!isNotificationOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        notificationContainerRef.current &&
        !notificationContainerRef.current.contains(event.target as Node)
      ) {
        setNotificationPinnedOpen(false);
        setNotificationHoverOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotificationPinnedOpen(false);
        setNotificationHoverOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isNotificationOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleSignOut = async () => {
    const confirmed = await confirmAction({
      title: 'Log out',
      message: 'Are you sure you want to log out?',
      confirmLabel: 'Log out',
    });
    if (!confirmed) return;
    try {
      await signOutAndClearClientState(user?.id);
    } catch (error: unknown) {
      console.error('Sign-out cleanup did not complete:', error);
    } finally {
      setUser(null);
      publishAuthSession(null);
      setMobileMenuOpen(false);
      window.location.replace('/login');
    }
  };

  if (isDedicatedPortal) return null;

  // On /home: sticky navbar with Logo + Name on left, Notifications + Profile on right (no category links).
  // On signed-in sub-pages: show clean Back to Home + Notifications + Profile icon.
  const showDesktopLinks = !user && (!hasTransparentHero || isScrolled);

  return (
    <>
      <header
        data-site-chrome="true"
        className={`${
          hasTransparentHero ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
        } z-40 transition-colors duration-200 ${
          isTransparent
            ? 'bg-transparent border-b border-transparent shadow-none'
            : 'ui-navbar'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-8">
          <div className="flex items-center justify-between h-16 md:h-[72px]">
            
            {user && !isHomePage ? (
              <Link
                href="/home"
                className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl text-[length:var(--font-button)] font-medium text-[var(--navbar-text)] hover:bg-[var(--color-surface)] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>Back to Home</span>
              </Link>
            ) : (
              <Link
                href={user ? '/home' : '/'}
                className="group flex min-h-11 items-center gap-2.5 flex-shrink-0 select-none py-1 transition-opacity duration-200 hover:opacity-90"
                aria-label="Dagat Ta Bai Home"
              >
                <div className="relative w-8 h-8 flex-shrink-0">
                  <Image
                    src="/logo.png"
                    alt="Dagat Ta Bai Logo"
                    width={32}
                    height={32}
                    style={{ width: 'auto', height: 'auto' }}
                    className={`object-contain ${
                      isTransparent ? 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]' : ''
                    }`}
                    priority={false}
                  />
                </div>

                <BrandWordmark isOnTransparentHero={isTransparent} className="transition-colors duration-200" />
              </Link>
            )}

            {!user && (
              <nav
                aria-label="Main Navigation"
                className={`hidden md:flex items-center gap-1 lg:gap-1.5 transition-all duration-200 ${
                  showDesktopLinks
                    ? 'opacity-100 translate-y-0 pointer-events-auto'
                    : 'opacity-0 -translate-y-2 pointer-events-none'
                }`}
              >
                {desktopLinks.map((link) => {
                  const isActive =
                    pathname === link.href ||
                    (link.href !== '/' &&
                      pathname?.startsWith(link.href) &&
                      !(link.href === '/apply' && pathname?.startsWith('/apply/status')));
                  return (
                    <Link
                      key={link.id}
                      href={link.href}
                      aria-current={isActive ? 'page' : undefined}
                      className={`nav-link relative min-h-11 inline-flex items-center px-3.5 py-2 rounded-xl transition-colors duration-150 ${
                        isActive
                          ? 'text-[var(--field-focus)]'
                          : isTransparent
                            ? 'text-white/95 hover:text-white hover:bg-white/10'
                            : 'text-[var(--color-text)] hover:text-[var(--color-title)] hover:bg-[var(--color-surface)]'
                      }`}
                    >
                      <span>{link.label}</span>
                      {isActive && (
                        <span className="absolute left-3.5 right-3.5 bottom-1.5 h-[2px] rounded-full bg-[var(--field-focus)]" />
                      )}
                    </Link>
                  );
                })}

                {weather && (
                  <Link
                    href="/weather"
                    className={`nav-link min-h-11 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl transition-colors duration-150 ${
                      isTransparent
                        ? 'text-white hover:bg-white/10'
                        : 'text-[var(--color-text)] hover:text-[var(--color-title)] hover:bg-[var(--color-surface)]'
                    }`}
                  >
                    <CloudSun className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{weather.temp}°C</span>
                  </Link>
                )}
              </nav>
            )}

            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 pointer-events-auto">
              {!isHomePage && (
                <div className="hidden md:block">
                  <ThemeToggle isTransparent={isTransparent} />
                </div>
              )}

              {user ? (
                <div className="flex items-center gap-2 sm:gap-2.5">
                  <div
                    ref={notificationContainerRef}
                    className="relative"
                    onMouseEnter={() => {
                      if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) return;
                      setNotificationHoverOpen(true);
                      void loadNotifications();
                    }}
                    onMouseLeave={() => setNotificationHoverOpen(false)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) return;
                        if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
                          setNotificationPinnedOpen(false);
                          setNotificationHoverOpen(false);
                          router.push('/notifications');
                          return;
                        }
                        if (notificationPinnedOpen) {
                          setNotificationPinnedOpen(false);
                          setNotificationHoverOpen(false);
                        } else {
                          setNotificationPinnedOpen(true);
                          void loadNotifications(true);
                        }
                      }}
                      aria-expanded={isNotificationOpen}
                      aria-haspopup="dialog"
                      aria-label={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : 'Notifications'}
                      className={`relative rounded-full p-2 transition-colors cursor-pointer ${
                        isTransparent
                          ? 'text-white hover:bg-white/15 drop-shadow-sm'
                          : isNotificationOpen
                            ? 'text-[#1F3F74] bg-white dark:bg-neutral-800 dark:text-[#5B9BD5]'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-neutral-800'
                      }`}
                    >
                      <Bell className="h-5 w-5" aria-hidden="true" />
                      {unreadNotifications > 0 && (
                        <span className="absolute right-1 top-1 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-4 text-white">
                          {unreadNotifications > 9 ? '9+' : unreadNotifications}
                        </span>
                      )}
                    </button>

                    {isNotificationOpen && user && (
                      <div
                        role="dialog"
                        aria-label="Notifications"
                        className="hidden md:block absolute right-0 top-full mt-2 w-[min(20rem,calc(100vw-2rem))] max-h-96 overflow-y-auto rounded-2xl bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-xl z-50 p-3"
                      >
                        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-neutral-800">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">Notifications</span>
                            {unreadNotifications > 0 && (
                              <span className="rounded-full bg-brand-navy-50 px-2 py-0.5 text-[10px] font-semibold text-brand-navy-500 dark:bg-brand-navy-900/60 dark:text-brand-teal-200">
                                {unreadNotifications} unread
                              </span>
                            )}
                          </div>
                          {notifications.length > 5 && (
                            <button
                              type="button"
                              onClick={() => setShowAllNotifications((prev) => !prev)}
                              className="text-[10px] font-semibold text-[#1F3F74] dark:text-[#4987BA] hover:underline cursor-pointer"
                            >
                              {showAllNotifications ? 'Show less' : `View all (${notifications.length})`}
                            </button>
                          )}
                        </div>
                        {loadingNotifications ? (
                          showDelayedNotifications ? (
                            <div className="space-y-2 py-2" aria-label="Loading notifications">
                              {[0, 1, 2].map((idx) => (
                                <div key={idx} className="rounded-xl border border-[var(--color-border)] p-2.5 space-y-1.5">
                                  <div className="skeleton h-3.5 w-2/3" />
                                  <div className="skeleton h-3 w-full" />
                                </div>
                              ))}
                            </div>
                          ) : null
                        ) : notifications.length === 0 ? (
                          <div className="py-6 text-center ui-card-body">
                            No notifications
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {(showAllNotifications ? notifications : notifications.slice(0, 5)).map((notif) => {
                              const isLoginAlert =
                                notif.type === 'new_device_login' || notif.type === 'new_location_login';
                              const isBusy = busyNotificationId === notif.id;

                              return (
                                <article
                                  key={notif.id}
                                  className={`p-2.5 rounded-xl text-xs leading-relaxed transition-colors ${
                                    notif.readat
                                      ? 'bg-slate-50 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400'
                                      : 'bg-brand-navy-50 dark:bg-brand-navy-900/50 text-slate-900 dark:text-white hover:bg-brand-navy-100 dark:hover:bg-brand-navy-800'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleNotificationAction(notif, 'read')}
                                    className="w-full text-left flex items-start gap-2 cursor-pointer disabled:cursor-default"
                                  >
                                    {notif.response === 'confirmed' ? (
                                      <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-500 dark:text-emerald-300 mt-0.5" />
                                    ) : notif.response === 'unrecognized' ? (
                                      <CircleAlert className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-300 mt-0.5" />
                                    ) : notif.type === 'new_device_login' ? (
                                      <MonitorSmartphone className="w-4 h-4 shrink-0 text-brand-navy-500 dark:text-brand-teal-300 mt-0.5" />
                                    ) : notif.type === 'new_location_login' ? (
                                      <MapPin className="w-4 h-4 shrink-0 text-brand-teal-500 dark:text-brand-teal-300 mt-0.5" />
                                    ) : notif.type === 'tour_status' ? (
                                      <Check className="w-4 h-4 shrink-0 text-emerald-500 dark:text-emerald-300 mt-0.5" />
                                    ) : notif.type === 'account_status' || notif.type === 'accountstatus' || notif.type === 'pin_reset' ? (
                                      <CircleAlert className="w-4 h-4 shrink-0 text-amber-500 dark:text-amber-300 mt-0.5" />
                                    ) : null}
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center justify-between gap-1.5">
                                        <p className="font-semibold text-[11px] text-slate-900 dark:text-white truncate">
                                          {notif.title ||
                                            (notif.type === 'new_location_login'
                                              ? 'New sign-in location detected'
                                              : notif.type === 'new_device_login'
                                                ? 'New sign-in detected'
                                                : 'Notification')}
                                        </p>
                                        {!notif.readat && (
                                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-navy-500 dark:bg-brand-teal-400" />
                                        )}
                                      </div>
                                      <p className="text-[10px] text-slate-600 dark:text-neutral-400 line-clamp-2">
                                        {notif.message ||
                                          (notif.type === 'new_location_login'
                                            ? `Accessed from ${notif.location || 'a new location'} via ${notif.browser || 'Browser'} on ${notif.platform || 'Unknown device'}.`
                                            : notif.type === 'new_device_login'
                                              ? `Accessed using ${notif.browser || 'Browser'} on ${notif.platform || 'Unknown device'}.`
                                              : '')}
                                      </p>
                                      <p className="text-[9px] text-slate-400 dark:text-neutral-500 mt-1">
                                        {new Date(notif.createdat).toLocaleString()}
                                      </p>
                                    </div>
                                  </button>
                                  {isLoginAlert && !notif.response && (
                                    <div className="mt-2 pl-6 flex flex-wrap gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleNotificationAction(notif, 'confirmed')}
                                        className="rounded-lg bg-brand-navy-500 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-brand-navy-600 disabled:opacity-50 cursor-pointer"
                                      >
                                        This was me
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleNotificationAction(notif, 'unrecognized')}
                                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-[10px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                                      >
                                        This wasn&apos;t me
                                      </button>
                                      {!notif.device_signed_out && (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handleLogoutNotificationDevice(notif)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-neutral-700 dark:text-slate-200 dark:hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                                        >
                                          <LogOut className="w-3 h-3" aria-hidden="true" />
                                          <span>Log out from this device</span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {isLoginAlert && notif.response === 'unrecognized' && !notif.device_signed_out && (
                                    <div className="mt-2 pl-6 flex flex-wrap gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleLogoutNotificationDevice(notif)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-neutral-700 dark:text-slate-200 dark:hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                                      >
                                        <LogOut className="w-3 h-3" aria-hidden="true" />
                                        <span>Log out from this device</span>
                                      </button>
                                    </div>
                                  )}
                                  {isLoginAlert && notif.device_signed_out && (
                                    <p className="mt-1.5 pl-6 text-[10px] text-slate-500 dark:text-neutral-400">
                                      This device was signed out.
                                    </p>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        )}
                        <div className="mt-3 pt-2.5 border-t border-[var(--color-border)]">
                          <button
                            type="button"
                            onClick={async () => {
                              setNotificationHoverOpen(false);
                              const confirmed = await confirmAction({
                                title: 'Log out from all devices',
                                message: 'This will sign you out on this device and every other browser or device where your account is logged in.',
                                confirmLabel: 'Log out all devices',
                              });
                              if (!confirmed) return;
                              try {
                                const res = await fetch('/api/auth/sign-out-all', {
                                  method: 'POST',
                                  credentials: 'same-origin',
                                });
                                const result = await res.json().catch(() => null);
                                if (!res.ok) throw new Error(result?.error || 'Could not sign out from all devices.');
                                broadcastDeviceRevoked(user.id, { allDevices: true });
                                await signOutAndClearClientState(user.id).catch(() => {});
                                showToast('Signed out from all devices.');
                                window.location.replace('/login');
                              } catch (err: unknown) {
                                showToast(err instanceof Error ? err.message : 'Could not sign out from all devices.', 'error');
                              }
                            }}
                            className="w-full min-h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-2 text-[length:var(--font-feedback)] font-medium text-[var(--color-danger)] transition-opacity hover:opacity-90 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Log out from all devices</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <Link
                    href="/profile"
                    title={`Account Settings (${getDisplayName(user)})`}
                    aria-label="Account Settings"
                    className={`relative group min-h-11 min-w-11 inline-flex items-center justify-center rounded-full transition-all cursor-pointer flex-shrink-0 ${
                      isTransparent
                        ? 'ring-2 ring-white/60 hover:ring-white'
                        : 'ring-1 ring-[var(--color-border)] hover:ring-[var(--field-focus)]'
                    }`}
                  >
                    <div className="relative w-8 h-8 rounded-full bg-[var(--color-navy)] text-white flex items-center justify-center font-bold text-xs overflow-hidden">
                      <span>{getDisplayName(user).charAt(0).toUpperCase()}</span>
                      {user.profileimageurl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={user.profileimageurl}
                          src={user.profileimageurl}
                          alt=""
                          width={32}
                          height={32}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          style={{ width: '32px', height: '32px', aspectRatio: '1 / 1' }}
                          onError={(event) => {
                            event.currentTarget.style.display = 'none';
                          }}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                      )}
                    </div>
                  </Link>

                  {!isHomePage && (
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className={`hidden sm:inline-flex min-h-11 min-w-11 items-center justify-center p-2 rounded-xl transition-colors cursor-pointer ${
                        isTransparent
                          ? 'text-white/90 hover:text-rose-200 hover:bg-white/15'
                          : 'text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]'
                      }`}
                      title="Sign Out"
                      aria-label="Sign Out"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                /* Public / Visitor: Sign Up uses secondary outline so each page's main CTA stays the single gold button */
                showDelayedAuth ? (
                  <div className="skeleton h-10 w-24 !rounded-full" aria-hidden="true" />
                ) : (
                <Link
                  href="/register"
                  className={
                    isTransparent
                      ? 'btn-nav-cta !border-white !text-white hover:!bg-white/15'
                      : 'btn-nav-cta'
                  }
                >
                  Sign Up
                </Link>
                )
              )}

              {!user && (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className={`menu-toggle md:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    isTransparent
                      ? 'text-white hover:bg-white/15'
                      : 'text-[var(--navbar-text)] hover:bg-[var(--color-surface)]'
                  }`}
                  aria-label="Open menu"
                  aria-expanded={mobileMenuOpen}
                >
                  <Menu className="w-6 h-6" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-[10000] bg-black/60 transition-opacity duration-200"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />

          <aside
            data-site-chrome="true"
            className="fixed inset-y-0 right-0 z-[10001] w-full max-w-xs sm:max-w-sm ui-sidebar flex flex-col justify-between overflow-y-auto transition-colors duration-200"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation Menu"
          >
            <div className="p-5 border-b border-[var(--navbar-border)] flex items-center justify-between">
              <Link
                href={user ? '/home' : '/'}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center gap-2.5"
              >
                <div className="relative w-8 h-8 flex-shrink-0">
                  <Image
                    src="/logo.png"
                    alt="Dagat Ta Bai Logo"
                    width={32}
                    height={32}
                    style={{ width: 'auto', height: 'auto' }}
                    className="object-contain"
                  />
                </div>
                <BrandWordmark />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-[var(--color-text)] hover:text-[var(--color-title)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-1.5 flex-1 overflow-y-auto">
              {mobileDrawerLinks.map((link) => {
                const isActive = pathname === link.href;
                return (
                  <Link
                    key={link.id}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`nav-link flex min-h-11 items-center justify-between px-4 py-3 rounded-xl transition-colors ${
                      isActive
                        ? 'text-[var(--field-focus)] bg-[var(--color-surface)]'
                        : 'text-[var(--color-text)] hover:text-[var(--color-title)] hover:bg-[var(--color-surface)]'
                    }`}
                  >
                    <span>{link.label}</span>
                    <ChevronRight className="w-4 h-4 opacity-60" aria-hidden="true" />
                  </Link>
                );
              })}

              {weather && (
                <Link
                  href="/weather"
                  onClick={() => setMobileMenuOpen(false)}
                  className="nav-link flex min-h-11 items-center gap-3 px-4 py-3 rounded-xl text-[var(--color-text)] hover:text-[var(--color-title)] hover:bg-[var(--color-surface)] transition-colors"
                >
                  <CloudSun className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <div>
                    <span className="font-semibold text-[var(--color-title)]">{weather.temp}°C</span>
                    <span className="text-[var(--color-text)] ml-2">{weather.condition}</span>
                  </div>
                </Link>
              )}
            </div>

            <div className="p-5 border-t border-[var(--navbar-border)] space-y-4">
              <ThemeToggle variant="drawer" />

              {user && (
                <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
                  <Link
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-11 items-center gap-3 px-3 py-2 rounded-xl text-[length:var(--font-card-body)] font-medium text-[var(--color-title)] hover:bg-[var(--color-surface)] transition-colors"
                  >
                    <div className="w-7 h-7 rounded-full bg-[var(--color-navy)] text-white flex items-center justify-center font-bold text-xs">
                      {getDisplayName(user).charAt(0).toUpperCase()}
                    </div>
                    <div className="truncate">
                      <div className="text-[var(--color-title)] font-medium">{getDisplayName(user)}</div>
                      <div className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)] font-normal truncate">{user.email}</div>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleSignOut();
                    }}
                    className="w-full min-h-11 flex items-center gap-2.5 px-3 py-2 text-[length:var(--font-button)] font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] rounded-xl cursor-pointer transition-colors"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Log Out</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}
