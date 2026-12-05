
'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  Eye,
  EyeOff,
  Check,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const router = useRouter();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [focusedField, setFocusedField] = useState<'password' | 'confirm' | null>(null);
  const [touched, setTouched] = useState({
    password: false,
    confirm: false,
  });

  // Handle PKCE ?code= or ?token_hash= recovery redirects cleanly
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('code');
    const tokenHash = url.searchParams.get('token_hash');
    const type = url.searchParams.get('type');
    if (!code && !tokenHash) return;

    const supabase = createClient();
    const verifyRecovery = async () => {
      try {
        if (code) {
          await supabase.auth.exchangeCodeForSession(code);
        } else if (tokenHash && type === 'recovery') {
          await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
        }
      } catch (err) {
        console.error('Recovery session exchange failed:', err);
      }
    };

    void verifyRecovery();
  }, []);

  // Auto-dismiss floating error banner after 5 seconds
  useEffect(() => {
    if (errorMessage) {
      const timer = setTimeout(() => {
        setErrorMessage(null);
      }, 5000);

      return () => clearTimeout(timer);
    }
  }, [errorMessage]);

  // Password Validation
  const passwordChecks = useMemo(
    () => ({
      minLength: password.length >= 6,
      hasLetter: /[a-zA-Z]/.test(password),
      hasNumber: /\d/.test(password),
    }),
    [password],
  );

  const passwordValid =
    passwordChecks.minLength &&
    passwordChecks.hasLetter &&
    passwordChecks.hasNumber;

  const confirmValid =
    confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setTouched({
      password: true,
      confirm: true,
    });

    if (!passwordValid) return;

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const supabase = createClient();

      const { error } = await supabase.auth.updateUser({
        password,
      });

      if (error) {
        throw new Error(error.message);
      }

      setSuccess(true);

      setTimeout(() => {
        router.push('/login');
      }, 2000);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to update password';

      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page min-h-screen flex flex-col justify-between items-center py-8 bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">

      {/* Floating Error Banner */}
      {errorMessage && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-5 py-3 bg-rose-700 text-white rounded-full shadow-xl max-w-[90vw]">
          <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />

          <span className="text-[length:var(--font-feedback)] font-medium">
            {errorMessage.charAt(0).toUpperCase() +
              errorMessage.slice(1)}
          </span>
        </div>
      )}

      {/* Top Navigation */}
      <div className="w-full px-5 md:px-8 lg:px-12 flex items-center justify-start">
        {!success ? (
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--font-button)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors group"
          >
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />

            <span>Back to Sign In</span>
          </Link>
        ) : (
          <div className="h-11" />
        )}
      </div>

      {/* Main Area */}
      <div className="auth-container my-auto py-6">
        {success ? (
          /* Success View */
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full border-2 border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-success)] flex items-center justify-center mx-auto">
              <Check className="w-8 h-8 stroke-[2.5]" />
            </div>
            <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
              Password Updated!
            </h1>

            <p className="text-[length:var(--font-body)] text-[var(--color-text)]">
              Redirecting you to the sign-in page...
            </p>
          </div>
        ) : (
          <>
            {/* Header: Logo + Title */}
            <div className="flex flex-col items-center text-center mb-8 sm:mb-9">
              <Link
                href="/"
                className="inline-block transition-transform hover:scale-105 mb-3.5"
              >
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <Image
                    src="/logo.png"
                    alt="Dagat Ta Bai Logo"
                    width={64}
                    height={64}
                    style={{
                      width: 'auto',
                      height: 'auto',
                    }}
                    className="object-contain"
                    priority
                  />
                </div>
              </Link>
              <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
                Set New Password
              </h1>

              <p className="ui-card-body mt-1.5 max-w-xs mx-auto">
                Create a secure new password for your Dagat Ta Bai account.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-6">

              {/* New Password */}
              <div>
                <label
                  htmlFor="reset-password"
                  className={focusedField === 'password' ? 'focused' : undefined}
                >
                  New password
                </label>

                <div className="relative">
                  <input
                    id="reset-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onFocus={() => setFocusedField('password')}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => {
                      setFocusedField((c) => (c === 'password' ? null : c));
                      setTouched((t) => ({
                        ...t,
                        password: true,
                      }));
                    }}
                    className={`field-underline ${
                      touched.password && password ? '!pr-14' : '!pr-9'
                    } ${
                      touched.password && !passwordValid && password
                        ? 'error'
                        : ''
                    }`}
                  />

                  <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    {touched.password && password && (
                      passwordValid ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--auth-line-focus)] pointer-events-none" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)] pointer-events-none" />
                      )
                    )}

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() =>
                        setShowPassword(!showPassword)
                      }
                      className={`auth-eye-btn flex min-h-9 items-center justify-end pl-1 pr-0.5 cursor-pointer ${
                        focusedField === 'password' ? 'focused' : ''
                      }`}
                      aria-label={
                        showPassword
                          ? 'Hide password'
                          : 'Show password'
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Password Checklist */}
                {touched.password && password && !passwordValid && (
                  <div className="mt-2 py-1 space-y-1">
                    <p className="ui-feedback text-[var(--color-text-secondary)] mb-1">
                      Password must have:
                    </p>

                    {[
                      {
                        check: passwordChecks.minLength,
                        label: 'At least 6 characters',
                      },
                      {
                        check: passwordChecks.hasLetter,
                        label: 'At least one letter',
                      },
                      {
                        check: passwordChecks.hasNumber,
                        label: 'At least one number',
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center gap-2"
                      >
                        {item.check ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--field-focus)] flex-shrink-0" />
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border-2 border-[var(--color-border)] flex-shrink-0" />
                        )}

                        <span
                          className={`ui-feedback ${
                            item.check
                              ? 'text-[var(--color-title)]'
                              : 'text-[var(--color-text-secondary)]'
                          }`}
                        >
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Confirm Password */}
              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className={focusedField === 'confirm' ? 'focused' : undefined}
                >
                  Confirm New Password
                </label>

                <div className="relative">
                  <input
                    id="reset-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onFocus={() => setFocusedField('confirm')}
                    onChange={(e) =>
                      setConfirmPassword(e.target.value)
                    }
                    onBlur={() => {
                      setFocusedField((c) => (c === 'confirm' ? null : c));
                      setTouched((t) => ({
                        ...t,
                        confirm: true,
                      }));
                    }}
                    className={`field-underline ${
                      touched.confirm && confirmPassword ? '!pr-14' : '!pr-9'
                    } ${
                      touched.confirm && !confirmValid && confirmPassword
                        ? 'error'
                        : ''
                    }`}
                  />

                  <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    {touched.confirm && confirmPassword && (
                      confirmValid ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--auth-line-focus)] pointer-events-none" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)] pointer-events-none" />
                      )
                    )}

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() =>
                        setShowConfirm(!showConfirm)
                      }
                      className={`auth-eye-btn flex min-h-9 items-center justify-end pl-1 pr-0.5 cursor-pointer ${
                        focusedField === 'confirm' ? 'focused' : ''
                      }`}
                      aria-label={
                        showConfirm
                          ? 'Hide password'
                          : 'Show password'
                      }
                    >
                      {showConfirm ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {touched.confirm &&
                  confirmPassword &&
                  !confirmValid && (
                    <p className="field-error-text">
                      Passwords do not match
                    </p>
                  )}
              </div>

              {/* Update Password Button */}
              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full rounded-full mt-2"
              >
                {loading ? (
                  <div className="flex items-center justify-center gap-2">
                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Updating...</span>
                  </div>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </form>

            <p className="text-center ui-card-body pt-5">
              Remember your password?{' '}
              <Link
                href="/login"
                className="text-[var(--color-title)] font-semibold hover:underline transition-colors"
              >
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>

      {/* Empty Bottom Anchor */}
      <div className="w-full max-w-sm sm:max-w-md" />
    </div>
  );
}
