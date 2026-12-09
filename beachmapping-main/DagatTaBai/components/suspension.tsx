'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AlertTriangle, LogOut, Mail, RefreshCw } from 'lucide-react';
import { isPublicPortalDeployment } from '@/lib/security/portal-mode';

interface AccountState {
  id: string;
  role: string;
  status: 'active' | 'suspended';
  suspensionreason: string | null;
  statusreasontype?: string | null;
  suspendedat: string | null;
  suspensionendsat: string | null;
}

function isPublicPath(pathname: string | null): boolean {
  if (!pathname) return false;

  return pathname === '/' ||
    pathname === '/about' ||
    pathname === '/contact' ||
    pathname === '/weather' ||
    pathname === '/beaches' ||
    pathname.startsWith('/beaches/') ||
    pathname === '/faq' ||
    pathname === '/terms' ||
    pathname === '/privacy' ||
    pathname.startsWith('/privacy/') ||
    pathname === '/feedback' ||
    pathname === '/community-guidelines' ||
    pathname === '/owner-requirements';
}

async function fetchAccountState(): Promise<AccountState | null> {
  const response = await fetch('/api/auth/session', { cache: 'no-store' });
  if (!response.ok) throw new Error('Unable to verify account status.');
  const data = await response.json();
  return data.user as AccountState | null;
}

function formatDate(value: string | null): string {
  if (!value) return 'Unknown';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export function AccountSuspensionGate() {
  const pathname = usePathname();
  const router = useRouter();
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const isPublicRoute = isPublicPath(pathname);
  const bypassGate =
    isAdminRoute ||
    pathname === '/suspended' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/owner/login' ||
    pathname === '/owner/reset-pin' ||
    pathname === '/staff/login' ||
    pathname === '/staff/reset-password' ||
    pathname === '/unauthorized' ||
    pathname.startsWith('/auth/');
  const [account, setAccount] = useState<AccountState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bypassGate) return;

    let active = true;
    fetchAccountState()
      .then((user) => {
        if (!active) return;
        setAccount(user);
        setLoadError(false);
        setHasLoaded(true);
      })
      .catch(() => {
        if (active && !isPublicRoute) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bypassGate, isPublicRoute, pathname]);

  useEffect(() => {
    if (!account || account.status !== 'suspended') return;
    const isOwnerAccount = account.role === 'beach_owner' || account.role === 'beach_manager';
    const params = new URLSearchParams({ error: 'account_disabled' });
    if (account.suspensionreason) params.set('reason', account.suspensionreason);
    if (account.statusreasontype) params.set('reasontype', account.statusreasontype);
    if (account.suspensionendsat) params.set('suspendeduntil', account.suspensionendsat);
    void fetch('/api/auth/logout', { method: 'POST' })
      .catch(() => {})
      .finally(() => {
        const ownerLoginPath = isPublicPortalDeployment() ? '/login' : '/owner/login';
        router.replace(isOwnerAccount ? `${ownerLoginPath}?${params.toString()}` : `/login?${params.toString()}`);
      });
  }, [account, router]);

  const logOut = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
    }
  };

  const retryAccountCheck = useCallback(async () => {
    setLoading(true);
    try {
      const user = await fetchAccountState();
      setAccount(user);
      setLoadError(false);
      setHasLoaded(true);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  if (bypassGate) return null;

  const isSuspended = account?.status === 'suspended';
  if (loading && !hasLoaded) {
    return null;
  }

  if (!isSuspended && !loadError) return null;

  const isOwner = account?.role === 'beach_owner' || account?.role === 'beach_manager';
  const title = isSuspended
    ? isOwner ? 'Your beach listing account has been disabled' : 'Your account has been disabled'
    : 'We could not verify your account status';

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-suspension-title"
        aria-describedby="account-suspension-description"
        className="w-full max-w-md ui-modal p-5 shadow-2xl sm:p-6"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
          }
          if (event.key === 'Tab') {
            const items = dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)');
            if (!items?.length) return;
            const first = items[0];
            const last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }
        }}
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 id="account-suspension-title" className="ui-modal-title">
          {title}
        </h1>
        <div id="account-suspension-description" className="mt-4 space-y-3 ui-modal-body">
          {isSuspended ? (
            <>
              <p className="ui-modal-body"><span className="font-semibold text-[var(--color-title)]">Reason:</span> {account.suspensionreason?.trim() || 'No reason was provided. Please contact support.'}</p>
              <p className="ui-modal-body"><span className="font-semibold text-[var(--color-title)]">Disabled on:</span> {formatDate(account.suspendedat)}</p>
              <p className="ui-modal-body"><span className="font-semibold text-[var(--color-title)]">Duration:</span> {account.suspensionendsat ? `Until ${formatDate(account.suspensionendsat)}` : 'Indefinite'}</p>
              <p className="ui-modal-body pt-1">If you believe this is a mistake, please contact support.</p>
            </>
          ) : (
            <p className="ui-modal-body">We couldn&apos;t confirm your account status. Please retry or contact support.</p>
          )}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {loadError && !isSuspended && (
            <button
              type="button"
              onClick={() => void retryAccountCheck()}
              className="btn-secondary"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={() => void logOut()}
            disabled={loggingOut}
            className="btn-secondary"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Log out
          </button>
          <a
            href="mailto:support@dagattabai.ph"
            className="btn-primary"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            Contact Support
          </a>
        </div>
      </div>
    </div>
  );
}
