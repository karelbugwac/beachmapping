'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Settings,
  Star,
} from 'lucide-react';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { SidebarToggle } from '@/components/ui/sidebar-toggle';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  reviewCount?: number;
  beachName?: string;
}

const navItems = [
  {
    label: 'Dashboard',
    href: '/owner/dashboard',
    summary: 'Your resort overview and recent visitor activity.',
    icon: LayoutDashboard,
  },
  {
    label: 'Cottages & Sheds',
    href: '/owner/beach#cottages',
    summary: 'Review your cottage listings or add a new one.',
    icon: Building2,
  },
  {
    label: 'Reviews',
    href: '/owner/reviews',
    summary: 'Read guest ratings and manage review reports.',
    icon: Star,
  },
  {
    label: 'Settings',
    href: '/owner/account',
    summary: 'Update resort details and account preferences.',
    icon: Settings,
  },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  reviewCount = 0,
  beachName = 'Your Beach',
}: SidebarProps) {
  const pathname = usePathname();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [hoverTooltip, setHoverTooltip] = useState<{ label: string; left: number; top: number } | null>(null);

  const showNavTooltip = (label: string, element: HTMLAnchorElement) => {
    if (!collapsed) return;
    const rect = element.getBoundingClientRect();
    setHoverTooltip({ label, left: rect.right + 8, top: rect.top + rect.height / 2 });
  };

  useEffect(() => {
    if (!confirmLogout) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousDocumentOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousDocumentOverflow;
    };
  }, [confirmLogout]);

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
      <aside
        id="owner-sidebar"
        aria-label="Owner navigation"
        className={`fixed inset-y-0 left-0 z-40 flex h-[100dvh] shrink-0 flex-col border-r border-[#E8E0CE] bg-white shadow-sm transition-[width] duration-200 dark:border-neutral-800 dark:bg-neutral-950 ${
          collapsed ? 'w-20' : 'w-[248px]'
        }`}
      >
        <div className={`relative flex h-24 items-center border-b border-[#E8E0CE] dark:border-neutral-800 ${collapsed ? 'justify-center px-2' : 'gap-3 px-5'}`}>
          <Link
            aria-label={`${beachName} dashboard`}
            className="relative z-10 flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#124067]"
            href="/owner/dashboard"
          >
            <Image
              alt=""
              className="h-11 w-11 shrink-0 object-contain"
              height={44}
              src="/logo.png"
              width={44}
            />
            {!collapsed && (
              <span className="min-w-0 truncate font-display text-sm font-bold text-[#124067] dark:text-neutral-100">
                {beachName}
              </span>
            )}
          </Link>
          <SidebarToggle
            collapsed={collapsed}
            controls="owner-sidebar"
            onToggle={() => {
              setHoverTooltip(null);
              onToggleCollapse();
            }}
          />
        </div>

        <nav aria-label="Owner sections" className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-3 py-6">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.href.startsWith('/owner/beach')
              ? pathname.startsWith('/owner/beach')
              : pathname === item.href
                  || (item.href !== '/owner/dashboard' && pathname.startsWith(`${item.href}/`));

              return (
                <div className="relative" key={item.label}>
                  <Link
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    aria-describedby={collapsed ? 'owner-sidebar-tooltip' : undefined}
                    className={`group flex min-h-12 items-center rounded-xl text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#124067] ${
                    collapsed ? 'justify-center px-2' : 'gap-3 px-3'
                  } ${
                    active
                      ? 'bg-[#124067] text-white shadow-sm'
                      : 'text-slate-700 hover:bg-[#FAF6EE] hover:text-[#124067] dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                  }`}
                  href={item.href}
                  onMouseEnter={(event) => showNavTooltip(item.label, event.currentTarget)}
                  onMouseLeave={() => setHoverTooltip(null)}
                  onFocus={(event) => showNavTooltip(item.label, event.currentTarget)}
                  onBlur={() => setHoverTooltip(null)}
                  onClick={() => {
                    if (item.href.includes('#')) {
                      window.dispatchEvent(new CustomEvent('owner-section-change', {
                        detail: item.href.slice(item.href.indexOf('#') + 1),
                      }));
                    }
                  }}
                  prefetch={false}
                >
                  <Icon aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={1.9} />
                  {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                  {!collapsed && item.label === 'Reviews' && reviewCount > 0 && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? 'bg-white/15 text-white' : 'bg-[#FAF6EE] text-[#124067] dark:bg-neutral-800 dark:text-neutral-100'}`}>
                      {reviewCount}
                    </span>
                  )}
                </Link>
              </div>
            );
          })}
        </nav>

        <div className={`mt-auto border-t border-[#E8E0CE] p-3 dark:border-neutral-800 ${collapsed ? 'flex justify-center' : ''}`}>
          <button
            aria-label={collapsed ? 'Log out' : undefined}
            className={`flex min-h-11 items-center rounded-xl border border-red-200 bg-red-50 text-sm font-bold text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/60 ${
              collapsed ? 'w-12 justify-center' : 'w-full justify-center gap-2 px-3'
            }`}
            onClick={() => {
              setLogoutError('');
              setConfirmLogout(true);
            }}
            title={collapsed ? 'Log out' : undefined}
            type="button"
          >
            <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Log out</span>}
          </button>
        </div>

      </aside>

      {collapsed && hoverTooltip && (
        <div
          id="owner-sidebar-tooltip"
          className="pointer-events-none fixed z-[80] -translate-y-1/2 rounded-md bg-[#124067] px-2.5 py-1.5 text-xs font-semibold text-white shadow-md"
          role="tooltip"
          style={{ left: hoverTooltip.left, top: hoverTooltip.top }}
        >
          {hoverTooltip.label}
        </div>
      )}

      {confirmLogout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !loggingOut) setConfirmLogout(false);
          }}
        >
          <section
            aria-labelledby="owner-logout-title"
            aria-modal="true"
            className="w-full max-w-sm rounded-2xl border border-[#E8E0CE] bg-white p-6 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900"
            role="dialog"
          >
            <h2 className="font-display text-lg font-bold text-[#124067] dark:text-neutral-100" id="owner-logout-title">
              Log out?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-neutral-300">
              You will be signed out of your resort owner account.
            </p>
            {logoutError && (
              <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300" role="alert">
                {logoutError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="min-h-10 rounded-lg border border-[#E8E0CE] px-4 text-sm font-semibold text-slate-700 hover:bg-[#FAF6EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#124067] disabled:opacity-60 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                disabled={loggingOut}
                onClick={() => setConfirmLogout(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-wait disabled:opacity-70"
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
