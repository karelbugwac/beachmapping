'use client';

import React, { useEffect, useRef, useState, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  X,
  ShieldAlert,
} from 'lucide-react';
import { clearToasts, showToast } from '@/components/ui/feedback-toasts';
import { getSafeInternalRedirect } from '@/lib/utils/safe-redirect';
import {
  isAdminPortalPagePath,
  isApprovedOwnerRole,
  isOwnerPortalPagePath,
  isPublicPortalDeployment,
} from '@/lib/security/portal-mode';

function UserLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailConfirmed = searchParams.get('confirmed') === '1';
  const authError = searchParams.get('error');
  const prefilledEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [suspendedAccount, setSuspendedAccount] = useState<{ reason: string | null; reasontype: string | null; suspendeduntil: string | null } | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [dismissedLockout, setDismissedLockout] = useState(false);
  const [loginErrorMessage, setLoginErrorMessage] = useState<string | null>(null);
  const handledQueryRef = useRef<string | null>(null);

  const updateLockout = (seconds: number) => {
    if (seconds > 0) {
      const until = Date.now() + seconds * 1000;
      try {
        localStorage.setItem('dtb_login_lockout_until', String(until));
      } catch {}
      setLockoutSeconds(seconds);
      setDismissedLockout(false);
    } else {
      try {
        localStorage.removeItem('dtb_login_lockout_until');
      } catch {}
      setLockoutSeconds(0);
    }
  };

  useEffect(() => {
    try {
      const stored = localStorage.getItem('dtb_login_lockout_until');
      if (stored) {
        const until = Number(stored);
        const now = Date.now();
        if (Number.isFinite(until) && until > now) {
          const remaining = Math.ceil((until - now) / 1000);
          setLockoutSeconds(remaining);
        } else {
          localStorage.removeItem('dtb_login_lockout_until');
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      try {
        const stored = localStorage.getItem('dtb_login_lockout_until');
        if (stored) {
          const until = Number(stored);
          const remaining = Math.ceil((until - Date.now()) / 1000);
          if (remaining <= 0) {
            localStorage.removeItem('dtb_login_lockout_until');
            setLockoutSeconds(0);
          } else {
            setLockoutSeconds(remaining);
          }
        } else {
          setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
        }
      } catch {
        setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds > 0]);

  useEffect(() => {
    if (prefilledEmail) {
      setEmail(prefilledEmail);
    }
  }, [prefilledEmail]);

  useEffect(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const hashParams = hash.startsWith('#') ? new URLSearchParams(hash.slice(1)) : null;
    const hashAccessToken = hashParams?.get('access_token');
    const hashRefreshToken = hashParams?.get('refresh_token');
    const hashError = hashParams?.get('error');
    const hashErrorDescription = hashParams?.get('error_description');

    const queryKey = `${searchParams.toString()}|${hash}`;
    if (!emailConfirmed && !authError && !hashAccessToken && !hashError) return;
    if (handledQueryRef.current === queryKey) return;
    handledQueryRef.current = queryKey;

    if (hashAccessToken && hashRefreshToken) {
      let lockedUntil = 0;
      try {
        lockedUntil = Number(localStorage.getItem('dtb_login_lockout_until') || 0);
      } catch {}
      if (Number.isFinite(lockedUntil) && lockedUntil > Date.now()) {
        const remaining = Math.ceil((lockedUntil - Date.now()) / 1000);
        updateLockout(remaining);
        void createClient().auth.signOut().catch(() => {});
        router.replace('/login', { scroll: false });
        return;
      }
      const supabase = createClient();
      void supabase.auth
        .setSession({ access_token: hashAccessToken, refresh_token: hashRefreshToken })
        .then(({ error }) => {
          if (error) {
            showToast(error.message || 'Could not complete Google sign-in.', 'error');
            router.replace('/login', { scroll: false });
            return;
          }
          showToast('Successfully logged in!');
          const redirectUrl = getSafeInternalRedirect(searchParams.get('redirect'), '/home');
          router.replace(redirectUrl);
          router.refresh();
        });
      return;
    }

    if (hashError || hashErrorDescription) {
      showToast(hashErrorDescription || `Google sign-in error: ${hashError}`, 'error');
      router.replace('/login', { scroll: false });
      return;
    }

    if (emailConfirmed) {
      showToast('Email confirmed. You can now sign in.');
      router.replace('/login', { scroll: false });
    }
    if (authError) {
      if (authError === 'rate_limited') {
        const retryParam = Number(searchParams.get('retryAfter') || 0);
        const retrySecs = Number.isFinite(retryParam) && retryParam > 0 ? retryParam : 15 * 60;
        updateLockout(retrySecs);
        const mins = Math.ceil(retrySecs / 60);
        const waitText = retrySecs >= 60 ? `${mins} minute${mins > 1 ? 's' : ''}` : `${retrySecs} seconds`;
        const msg = `Too many failed login attempts. Please wait ${waitText} before trying again.`;
        setLoginErrorMessage(msg);
        router.replace('/login', { scroll: false });
        return;
      }

      if (authError === 'account_suspended' || authError === 'account_disabled') {
        clearToasts();
        void createClient().auth.signOut().catch(() => {});
        setSuspendedAccount({
          reason: searchParams.get('reason') || null,
          reasontype: searchParams.get('reasontype') || null,
          suspendeduntil: searchParams.get('suspendeduntil') || null,
        });
        router.replace('/login', { scroll: false });
        return;
      }

      if (authError === 'device_signed_out') {
        clearToasts();
        void createClient().auth.signOut({ scope: 'local' }).catch(() => {});
        showToast('This device was signed out. Please sign in again.', 'error');
        router.replace('/login', { scroll: false });
        return;
      }

      const errorDescription = searchParams.get('error_description');
      const errorMessages: Record<string, string> = {
        google_auth_failed: 'Google sign in failed. Please check your credentials.',
        code_exchange_failed: 'Authentication session exchange failed.',
        no_auth_code: 'No authorization code returned from provider.',
        access_denied: 'Google sign-in was canceled or denied.',
        oauth_redirect_failed: 'Could not connect to Google sign-in.',
        oauth_processing_error: 'Error completing account authentication.',
      };
      showToast(
        errorDescription || errorMessages[authError] || `Sign-in error: ${authError}`,
        'error'
      );
      router.replace('/login', { scroll: false });
    }
  }, [emailConfirmed, authError, router, searchParams]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const loginEmailError =
    touched.email && email && !emailValid
      ? 'Please enter a valid email address'
      : submitted && !email.trim()
      ? 'Please enter your email address'
      : null;
  const loginPasswordError =
    (submitted || touched.password) && !password
      ? 'Please enter your password'
      : null;

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setTouched({ email: true, password: true });

    if (!emailValid || !password) {
      return;
    }

    if (lockoutSeconds > 0) {
      return;
    }

    setLoginErrorMessage(null);
    setLoading(true);
    setSuspendedAccount(null);
    clearToasts();
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (data.code === 'ACCOUNT_SUSPENDED' || data.code === 'ACCOUNT_DISABLED') {
        clearToasts();
        void createClient().auth.signOut().catch(() => {});
        setSuspendedAccount({ reason: data.reason || null, reasontype: data.reasontype || null, suspendeduntil: data.suspendeduntil || null });
        return;
      }
      if (res.status === 429) {
        const retrySecs = typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0
          ? data.retryAfterSeconds
          : 15 * 60;
        updateLockout(retrySecs);
        const msg = data.error || 'Too many failed login attempts. Please wait before trying again.';
        setLoginErrorMessage(msg);
        return;
      }
      if (!res.ok || data.error) {
        const msg = data.error || 'Invalid email or password.';
        showToast(msg, 'error');
        return;
      }

      showToast('Successfully logged in!');
      window.dispatchEvent(new CustomEvent('dtb_login_completed', {
        detail: { userId: data.user.id },
      }));
      const publicDeployment = isPublicPortalDeployment();
      const userRole = data.user?.role;
      const defaultRedirect =
        !publicDeployment && userRole === 'admin'
          ? '/admin/dashboard'
          : isApprovedOwnerRole(userRole)
          ? '/owner/dashboard'
          : '/home';
      const candidateRedirect = getSafeInternalRedirect(searchParams.get('redirect'), defaultRedirect);
      const isForbiddenRedirect =
        (isAdminPortalPagePath(candidateRedirect) && (publicDeployment || userRole !== 'admin')) ||
        (isOwnerPortalPagePath(candidateRedirect) &&
          !(isApprovedOwnerRole(userRole) || (!publicDeployment && userRole === 'admin')));
      const redirectUrl = isForbiddenRedirect ? defaultRedirect : candidateRedirect;
      // Full navigation so no stale client state (session snapshot, router cache,
      // component state) survives from before logout into the freshly logged-in session.
      window.location.assign(redirectUrl);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials.';
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (lockoutSeconds > 0) {
      return;
    }
    
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/api/auth/callback/google`;
      
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (error) {
        console.error('Google OAuth error:', error);
        showToast('Google sign-in failed. Please try again.', 'error');
        return;
      }

      if (data.url) {
        // Store redirect target in cookie for callback
        const redirectTarget = getSafeInternalRedirect(searchParams.get('redirect'), '/home');
        document.cookie = `dtb_oauth_redirect=${encodeURIComponent(redirectTarget)}; path=/; max-age=600; SameSite=Lax`;
        window.location.href = data.url;
      }
    } catch (err) {
      console.error('Google OAuth error:', err);
      showToast('Google sign-in failed. Please try again.', 'error');
    }
  };

  return (
    <div className="auth-page min-h-screen flex flex-col justify-between items-center py-8 bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      {lockoutSeconds > 0 && !dismissedLockout && (
        <div
          role="alert"
          className="fixed left-1/2 top-5 z-[9999] flex w-[min(94vw,440px)] -translate-x-1/2 items-center justify-between gap-3 rounded-none border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] px-4 py-3 shadow-xl pointer-events-auto"
        >
          <div className="w-6 h-6 bg-[var(--color-danger-bg)] text-[var(--color-danger)] rounded-md flex items-center justify-center shrink-0 select-none">
            <span className="font-bold text-xs leading-none">!</span>
          </div>

          <div className="flex-1 text-center ui-feedback leading-snug">
            <span>Temporary Security Lockout: Please wait </span>
            <span className="font-semibold underline">
              {Math.floor(lockoutSeconds / 60) > 0
                ? `${Math.floor(lockoutSeconds / 60)}m ${lockoutSeconds % 60}s`
                : `${lockoutSeconds}s`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDismissedLockout(true)}
            className="flex min-h-9 min-w-9 items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-title)] rounded-md shrink-0 transition-colors cursor-pointer"
            aria-label="Dismiss lockout notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="w-full px-5 md:px-8 lg:px-12 flex items-center justify-start">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1 text-[length:var(--font-button)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors group"
        >
          <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          <span>Back to Home</span>
        </Link>
      </div>

      <div className="auth-container my-auto py-4">
        
        <div className="flex flex-col items-center text-center mb-8 sm:mb-9">
          <Link href="/" className="inline-block transition-transform hover:scale-105 mb-3.5">
            <div className="relative w-16 h-16 flex items-center justify-center">
              <Image
                src="/logo.png"
                alt="Dagat Ta Bai Logo"
                width={64}
                height={64}
                style={{ width: 'auto', height: 'auto' }}
                className="object-contain"
                priority
              />
            </div>
          </Link>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
            Welcome back
          </h1>
          <p className="ui-card-body mt-1.5 max-w-xs mx-auto">
            Share your favorite coastal destinations in Binongkalan.
          </p>
        </div>

        <form onSubmit={handleEmailLogin} noValidate className="space-y-6">
          <div>
            <label
              htmlFor="login-email"
              className={focusedField === 'email' ? 'focused' : undefined}
            >
              Email address
            </label>
            <div className="relative">
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onFocus={() => setFocusedField('email')}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => {
                  setFocusedField((curr) => (curr === 'email' ? null : curr));
                  setTouched((t) => ({ ...t, email: true }));
                }}
                aria-invalid={Boolean(loginEmailError)}
                className={`field-underline ${loginEmailError ? '!pr-7 error' : ''}`}
              />
              {loginEmailError && (
                <div className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2">
                  <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)]" />
                </div>
              )}
            </div>
            {loginEmailError && (
              <p className="field-error-text">
                {loginEmailError}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="login-password"
                className={`!mb-0 ${focusedField === 'password' ? 'focused' : ''}`}
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-[length:var(--font-label)] font-medium text-[var(--color-title)] hover:underline transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onFocus={() => setFocusedField('password')}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => {
                  setFocusedField((curr) => (curr === 'password' ? null : curr));
                  setTouched((t) => ({ ...t, password: true }));
                }}
                aria-invalid={Boolean(loginPasswordError)}
                className={`field-underline ${loginPasswordError ? '!pr-14 error' : '!pr-9'}`}
              />
              <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {loginPasswordError && (
                  <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)] pointer-events-none" />
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword(!showPassword)}
                  className={`auth-eye-btn flex min-h-9 items-center justify-end pl-1 pr-0.5 cursor-pointer ${
                    focusedField === 'password' ? 'focused' : ''
                  }`}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
            {loginPasswordError && (
              <p className="field-error-text">
                {loginPasswordError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || lockoutSeconds > 0}
            className="btn-primary w-full rounded-full mt-2"
          >
            {loading ? (
              <div className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                <span>Logging in...</span>
              </div>
            ) : (
              <span>Login</span>
            )}
          </button>
        </form>

        {suspendedAccount && (
          <div role="alert" className="ui-feedback-error mt-3 space-y-1">
            <p className="font-semibold">Your account has been disabled.</p>
            {suspendedAccount.reason && <p className="whitespace-pre-wrap">Reason: {suspendedAccount.reason}</p>}
            <p>
              This restriction is in effect {suspendedAccount.suspendeduntil ? `until ${new Date(suspendedAccount.suspendeduntil).toLocaleDateString()}` : 'until further notice'}.
            </p>
            <Link href="/contact" className="inline-block font-semibold underline">Contact us</Link>
          </div>
        )}

        <div className="relative flex items-center gap-3 my-5">
          <div className="flex-1 h-px bg-[var(--color-border)]" />
          <span className="ui-feedback text-[var(--color-text-secondary)] select-none">
            or continue with
          </span>
          <div className="flex-1 h-px bg-[var(--color-border)]" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading || lockoutSeconds > 0}
          className="btn-secondary w-full rounded-full gap-3"
        >
          <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FCC255"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <p className="text-center ui-card-body pt-5">
          Don&apos;t have an account?{' '}
          <Link
            href="/register"
            className="text-[var(--color-title)] font-semibold hover:underline transition-colors"
          >
            Register here
          </Link>
        </p>
      </div>

      <div className="w-full max-w-sm sm:max-w-md" />
    </div>
  );
}

export default function UserLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--color-bg)]" />}>
      <UserLoginForm />
    </Suspense>
  );
}
