'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  Settings,
  LogOut,
  Menu,
  LayoutDashboard,
  Users,
  ChevronLeft,
  ChevronRight,
  FileCheck,
  Palmtree,
  ClipboardList,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { showToast } from '@/components/ui/feedback-toasts';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { useRealtimeSync } from '@/lib/realtime-sync';
import { ShorelineMarker, VerifiedSanctuary } from '@/components/ui/coastal-icons';
import { ThemeToggle } from '@/components/themetoggle';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [pendingTourCount, setPendingTourCount] = useState<number>(0);
  const [pendingCoordCount, setPendingCoordCount] = useState<number>(0);
  const [pendingDeletionCount, setPendingDeletionCount] = useState<number>(0);
  const [sidebarTooltip, setSidebarTooltip] = useState<{ label: string; left: number; top: number } | null>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const isInitialLoadRef = useRef(true);
  const previousPendingCountRef = useRef(0);

  // Server middleware (proxy.ts) already guards /admin/* routes, so render immediately
  // while verifying session/email in the background in parallel with child page fetches.
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string>('');
  const authVerifiedRef = useRef(false);
  const tooltipTimerRef = useRef<number | null>(null);
  const shouldRenderLogin = pathname === '/admin/login';

  // Check authentication once on client side (do not re-query DB on every internal admin page click)
  useEffect(() => {
    if (shouldRenderLogin) {
      setIsAuthenticated(true);
      return;
    }

    if (authVerifiedRef.current) return;

    const checkAuth = async () => {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();

        if (!session?.user) {
          setIsAuthenticated(false);
          window.location.replace('/admin/login');
          return;
        }

        const role = (session.user.user_metadata?.role as string) || (session.user.app_metadata?.role as string);
        const isAllowedAdminEmail = Boolean(
          session.user.email &&
          ['official.dagattabai@gmail.com', 'admin@dagattabai.ph'].includes(session.user.email.toLowerCase())
        );
        if (role === 'admin' || isAllowedAdminEmail) {
          authVerifiedRef.current = true;
          setUserEmail(session.user.email || 'Admin');
          setIsAuthenticated(true);
          return;
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: profile } = await (supabase.from('profiles') as any)
          .select('role')
          .eq('id', session.user.id)
          .maybeSingle();

        if (profile?.role === 'admin') {
          authVerifiedRef.current = true;
          setUserEmail(session.user.email || 'Admin');
          setIsAuthenticated(true);
        } else {
          setIsAuthenticated(false);
          window.location.replace('/admin/login');
        }
      } catch (error) {
        console.error('Error verifying admin authorization:', error);
        setIsAuthenticated(false);
        window.location.replace('/admin/login');
      }
    };

    void checkAuth();
  }, [shouldRenderLogin]);

  const fetchCounts = () => {
    if (shouldRenderLogin || !isAuthenticated) return;

    fetch('/api/applications', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.applications && Array.isArray(data.applications)) {
          const count = data.applications.filter((a: any) => a.status === 'pending').length;
          setPendingCount(count);

          if (!isInitialLoadRef.current) {
            if (count > previousPendingCountRef.current) {
              showToast(
                `New application received! ${count - previousPendingCountRef.current} new pending application(s).`,
                'success'
              );
            }
          }
          previousPendingCountRef.current = count;
          isInitialLoadRef.current = false;
        }
      })
      .catch(() => {});

    fetch('/api/admin/beaches/tour-requests', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.pendingCount === 'number') {
          setPendingTourCount(data.pendingCount);
        }
      })
      .catch(() => {});

    fetch('/api/admin/beaches/coordinate-requests', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.pendingCount === 'number') {
          setPendingCoordCount(data.pendingCount);
        }
      })
      .catch(() => {});

    fetch('/api/admin/users/manage?role=deletion_requests&page=1&pageSize=10', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.roleCounts?.deletion_requests === 'number') {
          setPendingDeletionCount(data.roleCounts.deletion_requests);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (shouldRenderLogin || !isAuthenticated) return;
    fetchCounts();
  }, [shouldRenderLogin, isAuthenticated]);

  useRealtimeSync(() => {
    fetchCounts();
  }, { enabled: !shouldRenderLogin && isAuthenticated });

  useEffect(() => {
    if (!mobileOpen) return;

    const sidebar = sidebarRef.current;
    const firstControl = sidebar?.querySelector<HTMLElement>('[aria-label="Collapse sidebar"]');
    firstControl?.focus();

    const handleMenuKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        mobileMenuButtonRef.current?.focus();
        return;
      }

      if (event.key !== 'Tab' || !sidebar) return;
      const focusable = Array.from(
        sidebar.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')
      ).filter((element) => element.offsetParent !== null);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    sidebar?.addEventListener('keydown', handleMenuKeydown);
    return () => sidebar?.removeEventListener('keydown', handleMenuKeydown);
  }, [mobileOpen]);

  const closeMobileMenu = () => {
    setMobileOpen(false);
    mobileMenuButtonRef.current?.focus();
  };

  useEffect(() => () => {
    if (tooltipTimerRef.current !== null) window.clearTimeout(tooltipTimerRef.current);
  }, []);

  const openSidebarTooltip = (event: React.FocusEvent<HTMLAnchorElement> | React.PointerEvent<HTMLAnchorElement>, label: string) => {
    if (!collapsed) return;
    if ('pointerType' in event && event.pointerType === 'mouse' && !(event.currentTarget.matches(':hover'))) return;
    if (tooltipTimerRef.current !== null) window.clearTimeout(tooltipTimerRef.current);
    const target = event.currentTarget;
    tooltipTimerRef.current = window.setTimeout(() => {
      const rect = target.getBoundingClientRect();
      const left = Math.min(rect.right + 12, window.innerWidth - 180);
      setSidebarTooltip({ label, left: Math.max(8, left), top: Math.max(8, Math.min(rect.top + rect.height / 2, window.innerHeight - 36)) });
    }, 150);
  };

  const closeSidebarTooltip = () => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
    setSidebarTooltip(null);
  };

  const handleLogout = async () => {
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      await signOutAndClearClientState(user?.id);
    } catch (error: unknown) {
      console.error('Sign-out cleanup did not complete:', error);
    } finally {
      authVerifiedRef.current = false;
      showToast('Signed out successfully.', 'success');
      window.location.replace('/admin/login');
    }
  };

  const showAuthSkeleton = useDelayedLoading(!isAuthenticated && !shouldRenderLogin, 300);

  // If on login page, render children directly without dashboard chrome
  if (shouldRenderLogin) {
    return <>{children}</>;
  }

  // Redirecting / verifying session (delayed skeleton >300ms)
  if (!isAuthenticated) {
    if (!showAuthSkeleton) {
      return <div className="min-h-screen bg-[var(--color-bg)]" aria-hidden="true" />;
    }
    return (
      <div className="flex min-h-screen bg-[var(--color-bg)]" aria-busy="true" aria-label="Loading admin portal">
        <aside className="hidden lg:flex w-64 flex-col p-6 space-y-6 ui-sidebar">
          <div className="flex flex-col items-center gap-3">
            <div className="skeleton h-14 w-14 !rounded-xl" />
            <div className="skeleton h-5 w-32" />
          </div>
          <div className="space-y-2.5 pt-4">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="skeleton h-11 w-full !rounded-xl" />
            ))}
          </div>
        </aside>
        <main className="flex-1 p-4 sm:p-8 lg:p-10 space-y-6">
          <div className="skeleton h-10 w-64" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="skeleton h-32 w-full !rounded-2xl" />
            ))}
          </div>
          <div className="skeleton h-72 w-full !rounded-2xl" />
        </main>
      </div>
    );
  }

  const navItems = [
    {
      label: 'Dashboard',
      href: '/admin/dashboard',
      icon: LayoutDashboard,
      count: 0,
    },
    {
      label: 'Owner Applications',
      href: '/admin/applications',
      icon: VerifiedSanctuary,
      count: pendingCount,
    },
    {
      label: 'Manage Beaches',
      href: '/admin/beaches',
      icon: ShorelineMarker,
      count: pendingTourCount + pendingCoordCount,
    },
    {
      label: 'User Management',
      href: '/admin/users',
      icon: Users,
      count: pendingDeletionCount,
    },
    {
      label: 'Audit Logs',
      href: '/admin/audit-logs',
      icon: ClipboardList,
      count: 0,
    },
    {
      label: 'Settings',
      href: '/admin/account',
      icon: Settings,
      count: 0,
    },
  ];

  return (
    <div className="h-screen h-[100dvh] w-full flex overflow-hidden bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs transition-colors active:bg-black/60 lg:hidden"
          onClick={closeMobileMenu}
          aria-label="Close navigation"
        />
      )}

      {/* Admin Sidebar: Fixed height, does NOT scroll with main content */}
      <aside
        ref={sidebarRef}
        className={`ui-sidebar fixed lg:static top-0 h-screen h-[100dvh] flex-shrink-0 flex flex-col justify-between z-50 transition-all duration-300 ease-in-out overflow-visible ${
          collapsed ? 'w-[76px]' : 'w-[280px]'
        } ${
          mobileOpen ? 'visible translate-x-0 w-[280px]' : 'invisible -translate-x-full lg:visible lg:translate-x-0'
        }`}
        aria-label="Barangay Admin Navigation"
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
      >
        <button
          type="button"
          onClick={() => {
            if (mobileOpen) {
              setMobileOpen(false);
            } else {
              setCollapsed((value) => !value);
            }
          }}
          className="absolute -right-3.5 top-1/2 z-[60] hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] shadow-md transition-colors hover:bg-[var(--color-bg)] lg:flex cursor-pointer"
          title={mobileOpen ? 'Close sidebar' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={mobileOpen ? 'Close sidebar' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <div className="flex flex-col flex-1 overflow-y-auto no-scrollbar">
          {/* Top Header inside Sidebar */}
          <div
            className="px-5 py-6 border-b border-[var(--color-border)] flex flex-col items-center justify-center transition-all"
          >
            {collapsed ? (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl p-2 text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface)] hover:text-[var(--color-title)] cursor-pointer"
                title="Expand sidebar"
                aria-label="Expand sidebar"
                aria-expanded={false}
                aria-controls="admin-navigation"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            ) : (
              <>
                <div className="flex items-center justify-end w-full mb-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (mobileOpen) {
                        closeMobileMenu();
                      } else {
                        setCollapsed(true);
                      }
                    }}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface)] hover:text-[var(--color-title)] cursor-pointer"
                    title="Collapse sidebar"
                    aria-label="Collapse sidebar"
                    aria-expanded={true}
                    aria-controls="admin-navigation"
                  >
                    <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <Link
                  href="/admin/dashboard"
                  prefetch={false}
                  className="flex flex-col items-center gap-2 group rounded-lg"
                  title="Barangay Binongkalan Admin Portal"
                >
                  <Image
                    src="/logo.png"
                    alt="Dagat Ta Bai Logo"
                    width={56}
                    height={56}
                    style={{ width: 'auto', height: 'auto' }}
                    className="rounded-xl bg-[var(--color-surface)] p-1.5 object-contain border border-[var(--color-border)]"
                  />
                  <span className="font-heading text-base sm:text-lg font-semibold">
                    <span className="text-[var(--field-focus)]">Dagat Ta</span>{' '}
                    <span className="text-[var(--btn-primary-bg)]">Bai</span>
                  </span>
                </Link>

                <div className="text-center mt-2 space-y-1">
                  <p className="ui-card-body break-all">
                    {userEmail}
                  </p>
                  <p className="ui-feedback text-[var(--color-text-secondary)] uppercase tracking-wider">
                    Administrator
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Navigation Links */}
          <nav id="admin-navigation" className="p-4 space-y-6 pt-6 flex-1 flex flex-col" aria-label="Primary">
            <div className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/admin/dashboard' && pathname.startsWith(item.href));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    onClick={closeMobileMenu}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    onPointerEnter={(event) => openSidebarTooltip(event, item.label)}
                    onPointerLeave={closeSidebarTooltip}
                    onFocus={(event) => openSidebarTooltip(event, item.label)}
                    onBlur={closeSidebarTooltip}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') closeSidebarTooltip();
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`group relative flex min-h-11 items-center ${
                      collapsed ? 'justify-center px-2 py-3' : 'justify-between px-4 py-3'
                    } rounded-xl text-[length:var(--font-btn)] transition-all ${
                      isActive
                        ? 'border-l-2 border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] font-semibold'
                        : 'text-[var(--color-text)] hover:bg-[var(--color-surface)] hover:text-[var(--color-title)] font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon
                        className={`w-5 h-5 flex-shrink-0 transition-colors ${
                          isActive
                            ? 'text-[var(--color-title)]'
                            : 'text-[var(--color-text-secondary)] group-hover:text-[var(--color-title)]'
                        }`}
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>

                    {item.count > 0 && !collapsed && (
                      <span className="px-2.5 py-0.5 rounded-full ui-feedback border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)] flex-shrink-0 ml-2">
                        {item.count}
                      </span>
                    )}

                    {item.count > 0 && collapsed && (
                      <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--field-focus)]" />
                    )}
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>

        <div className={`p-4 border-t border-[var(--color-border)] space-y-2 ${collapsed ? 'flex flex-col items-center' : ''}`}>
          {!collapsed && <ThemeToggle variant="drawer" />}
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-11 w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[length:var(--font-btn)] font-medium text-[var(--color-danger)] transition-colors hover:bg-[var(--color-danger-bg)] cursor-pointer"
            title={collapsed ? 'Sign out' : undefined}
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {collapsed && sidebarTooltip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[55] -translate-y-1/2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-sm text-[var(--color-title)] shadow-lg"
          style={{ left: sidebarTooltip.left, top: sidebarTooltip.top }}
        >
          <span className="relative">{sidebarTooltip.label}</span>
        </div>
      )}

      {/* Main Content Area: Independent scroll container */}
      <div className="flex-1 flex flex-col h-screen h-[100dvh] min-w-0 overflow-hidden">
        {/* Mobile Header Toggle */}
        <div className="ui-navbar lg:hidden px-4 py-3 flex items-center justify-between flex-shrink-0">
          <button
            type="button"
            ref={mobileMenuButtonRef}
            onClick={() => {
              setCollapsed(false);
              setMobileOpen(true);
            }}
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-[var(--color-title)] transition-colors hover:bg-[var(--color-surface)] cursor-pointer"
            aria-label="Open sidebar"
            aria-expanded={mobileOpen}
            aria-controls="admin-navigation"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span className="text-sm font-semibold">Menu</span>
          </button>
          <span className="font-heading text-base font-semibold text-[var(--color-title)]">
            Admin Portal
          </span>
          <ThemeToggle />
        </div>

        <main className="flex-1 p-4 sm:p-8 lg:p-10 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
