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
import { isPublicPortalDeployment } from '@/lib/security/portal-mode';
import { ThemeToggle } from '@/components/themetoggle';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  reviewCount?: number;
  beachName?: string;
  operatorEmail?: string;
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
  operatorEmail = '',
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
      window.location.replace(isPublicPortalDeployment() ? '/login' : '/owner/login');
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
        className={`fixed left-0 top-0 z-50 flex h-fit max-h-[100dvh] shrink-0 flex-col overflow-y-auto ui-sidebar transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-[100dvh] lg:max-h-[100dvh] lg:overflow-visible ${
          collapsed && !mobileOpen ? 'w-20' : 'w-[240px]'
        } ${
          mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible lg:translate-x-0'
        }`}
      >
        {/* Collapse toggle */}
        <button
          type="button"
          onClick={() => {
            setHoverTooltip(null);
            if (mobileOpen) {
              onCloseMobile();
            } else {
              onToggleCollapse();
            }
          }}
          className="absolute -right-[22px] top-1/2 z-[60] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[14px] border-[1.5px] border-[#EADFC6] bg-white text-[#124067] shadow-[0_3px_12px_rgba(18,64,103,0.14)] transition-colors hover:bg-[#124067] hover:text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#C98A12] lg:flex cursor-pointer"
          title={collapsed ? 'Show sidebar' : 'Hide sidebar'}
          aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
          aria-expanded={!collapsed}
          aria-controls="owner-navigation"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" aria-hidden="true" /> : <ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        </button>

        <div className="flex min-h-0 flex-none flex-col lg:flex-1">
          {/* Header */}
          <div className="flex flex-none flex-col items-center border-b border-[var(--navbar-border)] px-4 py-3 lg:px-5 lg:py-6">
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
                    className="h-12 w-12 shrink-0 object-contain"
                    height={56}
                    src="/logo.png"
                    width={56}
                  />
                  <span className="ui-wordmark text-center truncate max-w-[210px]">
                    {beachName}
                  </span>
                </Link>
                {operatorEmail && (
                  <p className="ui-card-body break-all max-w-[210px]">
                    {operatorEmail}
                  </p>
                )}
                <span className="mt-1 text-[length:var(--font-feedback)] font-medium text-[var(--color-text-secondary)]">
                  Owner Portal
                </span>
                </>
            )}
          </div>

          {/* Navigation Links */}
          <nav id="owner-navigation" aria-label="Owner sections" className="min-h-0 flex-none space-y-1.5 px-3 py-3 lg:flex-1 lg:space-y-2 lg:overflow-y-auto lg:overscroll-contain lg:p-4 lg:pt-6">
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
                  className={`group relative flex min-h-11 items-center rounded-xl text-[length:var(--font-nav-link)] transition-colors ${
                    collapsed && !mobileOpen ? 'justify-center px-2 py-2' : 'justify-between px-3 py-2'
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
                  <div className="flex items-center gap-2.5 min-w-0">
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

        </div>
        {/* Footer: Theme toggle + Log Out */}
        <div className="flex-none space-y-2 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:space-y-3 lg:p-4">
          {!mobileOpen && (!collapsed ? (
            <ThemeToggle variant="drawer" />
          ) : (
            <div className="flex justify-center">
              <ThemeToggle />
            </div>
          ))}

          <button
            aria-label={collapsed && !mobileOpen ? 'Sign Out' : undefined}
            className={`flex min-h-11 items-center rounded-[var(--radius-md)] bg-transparent text-[length:var(--font-button)] font-medium text-[var(--color-danger)] transition-colors hover:bg-[var(--color-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
              collapsed && !mobileOpen ? 'w-12 mx-auto justify-center' : 'w-full justify-start gap-2 px-3'
            }`}
            onClick={() => {
              setLogoutError('');
              setConfirmLogout(true);
            }}
            title={collapsed && !mobileOpen ? 'Sign Out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
            {(!collapsed || mobileOpen) && <span>Sign Out</span>}
          </button>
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
              Log Out?
            </h2>
            <p className="mt-2 ui-modal-body">
              Are you sure you want to log out? You will be signed out of your resort owner account.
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
                Log Out
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
