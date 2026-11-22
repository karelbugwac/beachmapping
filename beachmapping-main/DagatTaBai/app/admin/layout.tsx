
'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  Settings,
  LogOut,
  Menu,
  LayoutDashboard,
  Users,
  ClipboardList,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { showToast } from '@/components/ui/feedback-toasts';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { useRealtimeSync } from '@/lib/realtime-sync';
import { ShorelineMarker, VerifiedSanctuary } from '@/components/ui/coastal-icons';
import { SidebarToggle } from '@/components/ui/sidebar-toggle';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarPreferenceLoaded, setSidebarPreferenceLoaded] = useState(false);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [pendingTourCount, setPendingTourCount] = useState<number>(0);
  const [pendingCoordCount, setPendingCoordCount] = useState<number>(0);
  const [sidebarTooltip, setSidebarTooltip] = useState<{
    label: string;
    left: number;
    top: number;
  } | null>(null);

  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const isInitialLoadRef = useRef(true);
  const previousPendingCountRef = useRef(0);
  const authVerifiedRef = useRef(false);
  const tooltipTimerRef = useRef<number | null>(null);

  const shouldRenderLogin = pathname === '/admin/login';

  // Load saved sidebar preference
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        setCollapsed(
          localStorage.getItem('dtb_admin_sidebar_collapsed') === 'true'
        );
      } catch (error) {
        console.error('Unable to read admin sidebar preference:', error);
      } finally {
        setSidebarPreferenceLoaded(true);
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  // Save sidebar preference
  useEffect(() => {
    if (!sidebarPreferenceLoaded) return;

    try {
      localStorage.setItem(
        'dtb_admin_sidebar_collapsed',
        String(collapsed)
      );
    } catch (error) {
      console.error('Unable to save admin sidebar preference:', error);
    }
  }, [collapsed, sidebarPreferenceLoaded]);

  // Authentication
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userEmail, setUserEmail] = useState<string>('');

  useEffect(() => {
    if (shouldRenderLogin || authVerifiedRef.current) return;

    const checkAuth = async () => {
      try {
        const supabase = createClient();

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          setIsAuthenticated(false);
          window.location.replace('/admin/login');
          return;
        }

        const role =
          (session.user.user_metadata?.role as string) ||
          (session.user.app_metadata?.role as string);

        const isAllowedAdminEmail =
          Boolean(session.user.email &&
          ['official.dagattabai@gmail.com', 'admin@dagattabai.ph'].includes(session.user.email.toLowerCase()));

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

  // Fetch pending application and request counts
  const fetchCounts = useCallback(() => {
    if (shouldRenderLogin || !isAuthenticated) return;

    fetch('/api/applications', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.applications && Array.isArray(data.applications)) {
          const count = data.applications.filter(
            (application: { status?: string }) =>
              application.status === 'pending'
          ).length;

          setPendingCount(count);

          if (!isInitialLoadRef.current) {
            if (count > previousPendingCountRef.current) {
              showToast(
                `New application received! ${
                  count - previousPendingCountRef.current
                } new pending application(s).`,
                'success'
              );
            }
          }

          previousPendingCountRef.current = count;
          isInitialLoadRef.current = false;
        }
      })
      .catch(() => {});

    fetch('/api/admin/beaches/tour-requests', {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.pendingCount === 'number') {
          setPendingTourCount(data.pendingCount);
        }
      })
      .catch(() => {});

    fetch('/api/admin/beaches/coordinate-requests', {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (typeof data?.pendingCount === 'number') {
          setPendingCoordCount(data.pendingCount);
        }
      })
      .catch(() => {});
  }, [isAuthenticated, shouldRenderLogin]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  // Realtime updates
  useRealtimeSync(
    () => {
      fetchCounts();
    },
    { enabled: !shouldRenderLogin && isAuthenticated }
  );

  // Mobile sidebar keyboard accessibility
  useEffect(() => {
    if (!mobileOpen) return;

    const sidebar = sidebarRef.current;

    const firstControl = sidebar?.querySelector<HTMLElement>(
      'button[aria-label="Close admin navigation"], a[href], button:not(:disabled)'
    );

    firstControl?.focus();

    const handleMenuKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        mobileMenuButtonRef.current?.focus();
        return;
      }

      if (event.key !== 'Tab' || !sidebar) return;

      const focusable = Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled)'
        )
      ).filter((element) => element.offsetParent !== null);

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    sidebar?.addEventListener('keydown', handleMenuKeydown);

    return () => {
      sidebar?.removeEventListener('keydown', handleMenuKeydown);
    };
  }, [mobileOpen]);

  const closeMobileMenu = () => {
    setMobileOpen(false);

    if (window.matchMedia('(max-width: 1023px)').matches) {
      mobileMenuButtonRef.current?.focus();
    }
  };

  // Clear tooltip timer
  useEffect(() => {
    return () => {
      if (tooltipTimerRef.current !== null) {
        window.clearTimeout(tooltipTimerRef.current);
      }
    };
  }, []);

  // Sidebar tooltips
  const openSidebarTooltip = (
    event:
      | React.FocusEvent<HTMLAnchorElement>
      | React.PointerEvent<HTMLAnchorElement>,
    label: string
  ) => {
    if (!collapsed || mobileOpen) return;

    if (
      'pointerType' in event &&
      event.pointerType === 'mouse' &&
      !event.currentTarget.matches(':hover')
    ) {
      return;
    }

    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
    }

    const target = event.currentTarget;

    tooltipTimerRef.current = window.setTimeout(() => {
      const rect = target.getBoundingClientRect();
      const left = Math.min(rect.right + 12, window.innerWidth - 180);

      setSidebarTooltip({
        label,
        left: Math.max(8, left),
        top: Math.max(
          8,
          Math.min(
            rect.top + rect.height / 2,
            window.innerHeight - 36
          )
        ),
      });
    }, 150);
  };

  const closeSidebarTooltip = () => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }

    setSidebarTooltip(null);
  };

  // Logout
  const handleLogout = async () => {
    try {
      const supabase = createClient();

      const {
        data: { user },
      } = await supabase.auth.getUser();

      await signOutAndClearClientState(user?.id);
    } catch (error: unknown) {
      console.error('Sign-out cleanup did not complete:', error);
    } finally {
      authVerifiedRef.current = false;
      showToast('Signed out successfully.', 'success');
      window.location.replace('/admin/login');
    }
  };

  // Render login page without admin sidebar
  if (shouldRenderLogin) {
    return <>{children}</>;
  }

  // Show loading while authentication is being checked
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-black text-brand-navy-500 dark:text-brand-teal-300">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-current" />
      </div>
    );
  }

  // Sidebar navigation items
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
      count: 0,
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

  const isCollapsed = collapsed && !mobileOpen;

  return (
    <div className="admin-console flex h-screen h-[100dvh] w-full overflow-hidden bg-slate-50 font-sans text-slate-900 dark:bg-black dark:text-neutral-100">

      {/* Mobile Backdrop */}
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs transition-colors active:bg-black/70 lg:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-white motion-reduce:transition-none"
          onClick={closeMobileMenu}
          aria-label="Close navigation"
        />
      )}

      {/* Sidebar Container */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-[300px] transition-transform duration-200 motion-reduce:transition-none lg:relative lg:z-30 lg:h-[100dvh] lg:flex-shrink-0 lg:transition-[width] lg:duration-200 ${
          collapsed ? 'lg:w-[88px]' : 'lg:w-[300px]'
        } ${
          mobileOpen
            ? 'visible translate-x-0'
            : 'invisible -translate-x-full lg:visible lg:translate-x-0'
        }`}
      >
        <aside
          ref={sidebarRef}
          id="admin-sidebar"
          className="relative flex h-full w-full flex-col border-r border-admin-gray-200 bg-white"
          aria-label="Barangay Admin Navigation"
          role={mobileOpen ? 'dialog' : undefined}
          aria-modal={mobileOpen ? true : undefined}
        >
          {/* Sidebar Header */}
          <div className="relative flex flex-col items-center border-b border-admin-gray-200 px-4 py-6">

              {/* Mobile Close Button */}
              <button
                type="button"
                onClick={closeMobileMenu}
                className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-admin-gray-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-navy lg:hidden"
                aria-label="Close admin navigation"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>

              {/* Logo */}
              <Link
                href="/admin/dashboard"
                prefetch={false}
                onClick={closeMobileMenu}
                className="relative z-10 flex shrink-0 items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-navy"
                title="Barangay Binongkalan Admin Portal"
              >
                <Image
                  src="/logo.png"
                  alt="Dagat Ta Bai"
                  width={96}
                  height={110}
                  className={`h-auto object-contain transition-[width] duration-200 motion-reduce:transition-none ${
                    isCollapsed ? 'w-12' : 'w-24'
                  }`}
                />
              </Link>

              <SidebarToggle
                collapsed={collapsed}
                controls="admin-sidebar"
                onToggle={() => setCollapsed((value) => !value)}
              />

            {/* Admin Information */}
            {!isCollapsed && (
              <div className="mt-4 w-full space-y-1 text-center">
                <p className="break-all text-base font-medium text-admin-gray-800">
                  {userEmail}
                </p>

                <p className="text-xs font-bold uppercase tracking-wider text-admin-navy">
                  Administrator
                </p>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            {/* Navigation */}
            <nav
              id="admin-navigation"
              className="flex-1 px-4 py-6"
              aria-label="Primary"
            >
              <div className="space-y-2">
                {navItems.map((item) => {
                  const Icon = item.icon;

                  const isActive =
                    pathname === item.href ||
                    (item.href !== '/admin/dashboard' &&
                      pathname.startsWith(item.href));

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      onClick={closeMobileMenu}
                      aria-current={isActive ? 'page' : undefined}
                      aria-label={item.label}
                      onPointerEnter={(event) =>
                        openSidebarTooltip(event, item.label)
                      }
                      onPointerLeave={closeSidebarTooltip}
                      onFocus={(event) =>
                        openSidebarTooltip(event, item.label)
                      }
                      onBlur={closeSidebarTooltip}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          closeSidebarTooltip();
                        }
                      }}
                      title={item.label}
                      className={`group relative flex min-h-14 items-center rounded-[10px] px-4 text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-navy ${
                        isCollapsed
                          ? 'justify-center'
                          : 'justify-between'
                      } ${
                        isActive
                          ? 'bg-admin-navy font-bold text-white shadow-sm'
                          : 'bg-transparent text-admin-gray-600 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`flex min-w-0 items-center ${
                          isCollapsed ? '' : 'gap-4'
                        }`}
                      >
                        <Icon
                          className={`h-6 w-6 shrink-0 transition-colors motion-reduce:transition-none ${
                            isActive
                              ? 'text-white'
                              : 'text-admin-gray-600'
                          }`}
                          strokeWidth={1.8}
                          aria-hidden="true"
                        />

                        {!isCollapsed && (
                          <span className="overflow-hidden whitespace-nowrap">
                            {item.label}
                          </span>
                        )}
                      </span>

                      {/* Pending Count */}
                      {item.count > 0 && !isCollapsed && (
                        <span className="ml-2 flex min-w-[26px] shrink-0 items-center justify-center rounded-full bg-admin-sand px-2 py-0.5 text-xs font-bold text-admin-badge">
                          {item.count}
                        </span>
                      )}

                      {/* Collapsed Pending Indicator */}
                      {item.count > 0 && isCollapsed && (
                        <>
                          <span
                            className="absolute right-2 top-2 h-3 w-3 rounded-full border-2 border-white bg-admin-sand"
                            aria-hidden="true"
                          />

                          <span className="sr-only">
                            {item.count} pending
                          </span>
                        </>
                      )}
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>

          {/* Logout Button */}
          <div className="flex justify-center border-t border-admin-gray-200 p-4">
            <button
              type="button"
              onClick={handleLogout}
              className={`flex min-h-12 items-center justify-center gap-3 rounded-[10px] px-3 text-sm font-semibold text-admin-danger transition-colors hover:bg-rose-50 active:bg-rose-100 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-danger ${
                isCollapsed ? 'w-14' : 'w-full'
              }`}
              title={isCollapsed ? 'Sign Out' : undefined}
              aria-label="Sign Out"
            >
              <LogOut
                className="h-5 w-5 shrink-0"
                aria-hidden="true"
              />

              {!isCollapsed && (
                <span className="whitespace-nowrap">Sign Out</span>
              )}
            </button>
          </div>
        </aside>

      </div>

      {/* Collapsed Sidebar Tooltip */}
      {collapsed && !mobileOpen && sidebarTooltip && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-[55] -translate-y-1/2 rounded-md bg-slate-900 px-2.5 py-1.5 text-sm text-white shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
          style={{
            left: sidebarTooltip.left,
            top: sidebarTooltip.top,
          }}
        >
          <span
            className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900"
            aria-hidden="true"
          />

          <span className="relative">
            {sidebarTooltip.label}
          </span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden h-screen h-[100dvh]">

        {/* Mobile Header */}
        <div className="flex flex-shrink-0 items-center justify-between border-b border-admin-gray-200 bg-white p-4 lg:hidden">
          <button
            type="button"
            ref={mobileMenuButtonRef}
            onClick={() => {
              setMobileOpen(true);
            }}
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-slate-700 transition-colors hover:bg-slate-100 active:bg-slate-200 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:active:bg-neutral-800"
            aria-label="Open sidebar"
            aria-expanded={mobileOpen}
            aria-controls="admin-navigation"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            <span className="text-sm font-semibold">Menu</span>
          </button>

          <span className="font-bold text-sm text-brand-700 dark:text-sky-300">
            Admin Portal
          </span>
        </div>

        {/* Page Content */}
        <main className="min-w-0 flex-1 overflow-y-auto p-6 sm:p-8 lg:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}
