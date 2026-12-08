'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Settings,
  Star,
} from 'lucide-react';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { ThemeToggle } from '@/components/themetoggle';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  reviewCount?: number;
  beachName?: string;
}

const navItems = [
  {
    label: 'Dashboard',
    href: '/owner/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Manage Info',
    href: '/owner/beach',
    summary: 'Update your public resort listing.',
    icon: Building2,
  },
  {
    label: 'Reviews',
    href: '/owner/reviews',
    icon: Star,
  },
  {
    label: 'Settings',
    href: '/owner/account',
    icon: Settings,
  },
];

export function Sidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  onToggleCollapse,
  reviewCount = 0,
  beachName = 'Your Beach',
}: SidebarProps) {
  const pathname = usePathname();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [hoverTooltip, setHoverTooltip] = useState<{ label: string; left: number; top: number } | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  const showNavTooltip = (label: string, element: HTMLAnchorElement) => {
    if (!collapsed || mobileOpen) return;
    const rect = element.getBoundingClientRect();
    setHoverTooltip({ label, left: rect.right + 10, top: rect.top + rect.height / 2 });
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const sidebar = sidebarRef.current;
    const firstControl = sidebar?.querySelector<HTMLElement>('button:not(:disabled), a[href]');
    firstControl?.focus();

    const handleMenuKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile();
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
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => {
    if (!confirmLogout) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loggingOut) {
        setConfirmLogout(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [confirmLogout, loggingOut]);

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await signOutAndClearClientState();
      window.location.replace('/owner/login');
    } catch (error: unknown) {
      console.error('Sign-out cleanup did not complete:', error);
      setLogoutError('Could not complete sign out. Please try again.');
      setLoggingOut(false);
    }
  };

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={onCloseMobile}
          aria-label="Close navigation"
        />
      )}

      <aside
        ref={sidebarRef}
        id="owner-sidebar"
        aria-label="Owner navigation"
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        className={`fixed lg:static top-0 inset-y-0 left-0 z-50 flex h-screen supports-[height:100dvh]:h-dvh shrink-0 flex-col ui-sidebar transition-[width,transform] duration-200 overflow-visible ${
          collapsed && !mobileOpen ? 'w-20' : 'w-[240px]'
        } ${
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col flex-1 min-h-0 overflow-y-auto">
          {/* Header */}
          <div className={`relative ${collapsed && !mobileOpen ? 'px-2 py-4' : 'px-5 py-6'} border-b border-[var(--navbar-border)] flex flex-col items-center`}>
            {collapsed && !mobileOpen ? (
              <Link
                aria-label={`${beachName} dashboard`}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl"
                href="/owner/dashboard"
              >
                <Image
                  alt=""
                  className="h-10 w-10 shrink-0 object-contain"
                  height={40}
                  src="/logo.png"
                  width={40}
                />
              </Link>
            ) : (
              <>
                {mobileOpen && (
                  <div className="flex items-center justify-end w-full mb-2 lg:hidden">
                    <button
                      type="button"
                      onClick={onCloseMobile}
                      className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--color-text)] hover:bg-[var(--color-surface)] hover:text-[var(--color-title)] cursor-pointer"
                      aria-label="Close navigation"
                    >
                      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <Link
                  aria-label={`${beachName} dashboard`}
                  className="flex flex-col items-center gap-2.5 rounded-xl"
                  href="/owner/dashboard"
                  onClick={mobileOpen ? onCloseMobile : undefined}
                >
                  <Image
                    alt="Dagat Ta Bai Logo"
                    className="h-14 w-14 shrink-0 object-contain"
                    height={56}
                    src="/logo.png"
                    width={56}
                  />
                  <span className="ui-wordmark text-center truncate max-w-[210px]">
                    {beachName}
                  </span>
                </Link>
                <span className="mt-1 text-[length:var(--font-feedback)] font-medium text-[var(--color-text-secondary)]">
                  Owner Portal
                </span>
              </>
            )}

            {!mobileOpen && (
              <button
                type="button"
                onClick={() => {
                  setHoverTooltip(null);
                  onToggleCollapse();
                }}
                className={`absolute top-3 hidden lg:flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface)] hover:text-[var(--color-title)] cursor-pointer ${
                  collapsed ? 'left-1/2 -translate-x-1/2' : 'right-3'
                }`}
                title={collapsed ? 'Show sidebar' : 'Hide sidebar'}
                aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
                aria-expanded={!collapsed}
                aria-controls="owner-navigation"
              >
                {collapsed ? (
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>

          {/* Navigation Links */}
          <nav id="owner-navigation" aria-label="Owner sections" className="p-4 space-y-2 pt-6 flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.href.startsWith('/owner/beach')
                ? pathname.startsWith('/owner/beach')
                : pathname === item.href ||
                  (item.href !== '/owner/dashboard' && pathname.startsWith(`${item.href}/`));

              return (
                <Link
                  key={item.label}
                  aria-current={active ? 'page' : undefined}
                  aria-label={collapsed && !mobileOpen ? item.label : undefined}
                  aria-describedby={collapsed && !mobileOpen ? 'owner-sidebar-tooltip' : undefined}
                  className={`group relative flex min-h-12 items-center rounded-xl text-[length:var(--font-nav-link)] transition-colors ${
                    collapsed && !mobileOpen ? 'justify-center px-2 py-3' : 'justify-between px-4 py-3'
                  } ${
                    active
                      ? 'bg-[var(--color-surface)] text-[var(--color-title)] font-semibold border-l-[3px] border-[var(--field-focus)] shadow-2xs'
                      : 'text-[var(--color-text)] font-medium hover:bg-[var(--color-surface)] hover:text-[var(--color-title)]'
                  }`}
                  href={item.href}
                  onMouseEnter={(event) => showNavTooltip(item.label, event.currentTarget)}
                  onMouseLeave={() => setHoverTooltip(null)}
                  onFocus={(event) => showNavTooltip(item.label, event.currentTarget)}
                  onBlur={() => setHoverTooltip(null)}
                  onClick={() => {
                    if (mobileOpen) onCloseMobile();
                    if (item.href.includes('#')) {
                      window.dispatchEvent(new CustomEvent('owner-section-change', {
                        detail: item.href.slice(item.href.indexOf('#') + 1),
                      }));
                    }
                  }}
                  prefetch={false}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      aria-hidden="true"
                      className={`h-5 w-5 shrink-0 ${active ? 'text-[var(--field-focus)]' : ''}`}
                      strokeWidth={1.9}
                    />
                    {(!collapsed || mobileOpen) && (
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    )}
                  </div>

                  {(!collapsed || mobileOpen) && item.label === 'Reviews' && reviewCount > 0 && (
                    <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5 text-[length:var(--font-feedback)] font-medium text-[var(--color-title)]">
                      {reviewCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Footer: Theme toggle + Log out (inside scroll area so it stays reachable on small screens) */}
          <div className="mt-auto p-4 border-t border-[var(--navbar-border)] space-y-3">
            {(!collapsed || mobileOpen) ? (
              <ThemeToggle variant="drawer" />
            ) : (
              <div className="flex justify-center">
                <ThemeToggle />
              </div>
            )}

            <button
              aria-label={collapsed && !mobileOpen ? 'Log out' : undefined}
              className={`flex min-h-11 items-center rounded-xl border border-[#E5B8B0] bg-[#FFF4F2] text-sm font-bold text-[#9F2D22] transition-colors hover:bg-[#FCE9E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C98A12] dark:border-red-900 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/60 ${
                collapsed && !mobileOpen ? 'w-12 mx-auto justify-center' : 'w-full justify-center gap-2 px-3'
              }`}
              onClick={() => {
                setLogoutError('');
                setConfirmLogout(true);
              }}
              title={collapsed && !mobileOpen ? 'Log out' : undefined}
              type="button"
            >
              <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
              {(!collapsed || mobileOpen) && <span>Log out</span>}
            </button>
          </div>
        </div>
      </aside>

      {collapsed && !mobileOpen && hoverTooltip && (
        <div
          id="owner-sidebar-tooltip"
          className="pointer-events-none fixed z-[80] -translate-y-1/2 rounded-md bg-[var(--color-title)] px-2.5 py-1.5 text-[length:var(--font-feedback)] font-medium text-[var(--color-bg)] shadow-md"
          role="tooltip"
          style={{ left: hoverTooltip.left, top: hoverTooltip.top }}
        >
          {hoverTooltip.label}
        </div>
      )}

      {confirmLogout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !loggingOut) setConfirmLogout(false);
          }}
        >
          <section
            aria-labelledby="owner-logout-title"
            aria-modal="true"
            className="w-full max-w-sm ui-modal p-6 shadow-2xl"
            role="dialog"
          >
            <h2 className="ui-modal-title" id="owner-logout-title">
              Log out?
            </h2>
            <p className="mt-2 ui-modal-body">
              You will be signed out of your resort owner account.
            </p>
            {logoutError && (
              <p className="mt-3 ui-feedback-error rounded-lg px-3 py-2" role="alert">
                {logoutError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="btn-secondary"
                disabled={loggingOut}
                onClick={() => setConfirmLogout(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-700 px-4 text-[length:var(--font-button)] font-medium text-white hover:bg-rose-800 disabled:cursor-wait disabled:opacity-70 cursor-pointer"
                disabled={loggingOut}
                onClick={() => void handleLogout()}
                type="button"
              >
                {loggingOut && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />}
                Log out
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
