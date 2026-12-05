
'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
} from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import {
  filterFullNameInput,
  FULL_NAME_MESSAGES,
  validateFullName,
} from '@/lib/validation/fullName';
import { EMAIL_TAKEN_MESSAGE } from '@/lib/validation/registration';

export default function UserRegisterPage() {
  const router = useRouter();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    agreeConsent: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [nameInputError, setNameInputError] = useState<string | null>(null);
  const [emailInputError, setEmailInputError] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [focusedField, setFocusedField] = useState<
    'name' | 'email' | 'password' | 'confirmPassword' | null
  >(null);
  const [touched, setTouched] = useState({
    name: false,
    email: false,
    password: false,
    confirmPassword: false,
  });

  // Restore login lockout on mount so Google sign-in cannot bypass an active lockout
  useEffect(() => {
    try {
      const stored = localStorage.getItem('dtb_login_lockout_until');
      if (stored) {
        const until = Number(stored);
        const now = Date.now();
        if (Number.isFinite(until) && until > now) {
          setLockoutSeconds(Math.ceil((until - now) / 1000));
        } else {
          localStorage.removeItem('dtb_login_lockout_until');
        }
      }
    } catch {}
  }, []);

  // Tick the lockout countdown every second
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

  // ── Validation ──────────────────────────────────────────────
  const nameValidation = validateFullName(formData.name);
  const nameValid = nameValidation.ok && !nameInputError;
  const nameError = touched.name
    ? nameInputError || nameValidation.error
    : null;

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    formData.email.trim()
  );
  const emailFormatError =
    touched.email && formData.email && !emailValid
      ? 'Please enter a valid email address'
      : null;
  const emailErrorText = emailInputError || emailFormatError;

  const passwordChecks = useMemo(
    () => ({
      minLength: formData.password.length >= 6,
      hasLetter: /[a-zA-Z]/.test(formData.password),
      hasNumber: /\d/.test(formData.password),
    }),
    [formData.password]
  );

  const passwordValid =
    passwordChecks.minLength &&
    passwordChecks.hasLetter &&
    passwordChecks.hasNumber;

  const confirmValid =
    formData.confirmPassword.length > 0 &&
    formData.password === formData.confirmPassword;

  // Registration
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setTouched({
      name: true,
      email: true,
      password: true,
      confirmPassword: true,
    });

    const submittedName = validateFullName(formData.name);

    if (!nameInputError) {
      setNameInputError(submittedName.error);
    }

    if (!submittedName.ok || nameInputError) {
      showToast(
        nameInputError ||
          submittedName.error ||
          FULL_NAME_MESSAGES.required,
        'error'
      );
      return;
    }

    if (!emailValid) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }

    if (!passwordValid) {
      showToast('Please check the password requirements.', 'error');
      return;
    }

    if (!confirmValid) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    if (!formData.agreeConsent) {
      showToast(
        'You must agree to the Privacy Policy and Terms of Use.',
        'error'
      );
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: submittedName.value,
          email: formData.email.trim(),
          password: formData.password,
          confirmPassword: formData.confirmPassword,
          agreeToPrivacyPolicy: formData.agreeConsent,
        }),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        if (
          res.status === 409 &&
          data.error === EMAIL_TAKEN_MESSAGE
        ) {
          setEmailInputError(EMAIL_TAKEN_MESSAGE);
          return;
        }

        throw new Error(data.error || 'Registration failed.');
      }

      if (lockoutSeconds > 0) {
        const mins = Math.floor(lockoutSeconds / 60);
        const secs = lockoutSeconds % 60;
        const waitLabel = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
        showToast(`Account created! Please wait ${waitLabel} for the lockout to end before signing in.`);
      } else {
        showToast('Account created! Please sign in with your password.');
      }
      router.push(`/login?email=${encodeURIComponent(formData.email.trim())}`);
      router.refresh();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Registration failed.';

      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Google Sign In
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
        document.cookie = `dtb_oauth_redirect=${encodeURIComponent(
          '/home'
        )}; path=/; max-age=600; SameSite=Lax`;

        window.location.href = data.url;
      }
    } catch (err) {
      console.error('Google OAuth error:', err);
      showToast('Google sign-in failed. Please try again.', 'error');
    }
  };

  // Input Styling
  const inputCls = (hasError: boolean, rightPadClass = '') =>
    `field-underline ${rightPadClass} ${hasError ? 'error' : ''}`.trim();

  return (
    <div className="auth-page min-h-screen flex flex-col justify-between items-center py-8 bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">

      {/* Top Navigation */}
      <div className="w-full px-5 md:px-8 lg:px-12 flex items-center justify-start">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1 text-[length:var(--font-button)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors group"
        >
          <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          <span>Back to Home</span>
        </Link>
      </div>

      {/* Main Registration Area */}
      <div className="auth-container my-auto py-4">

        {/* Header */}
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
            Join the Coast
          </h1>

          <p className="ui-card-body mt-1.5 max-w-xs mx-auto">
            Discover. Explore. Experience Binongkalan.
          </p>
        </div>

        {/* Registration Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-6">

          {/* Full Name */}
          <div>
            <label
              htmlFor="register-full-name"
              className={focusedField === 'name' ? 'focused' : undefined}
            >
              Full name
            </label>

            <div className="relative">
              <input
                id="register-full-name"
                type="text"
                required
                maxLength={80}
                autoComplete="name"
                inputMode="text"
                value={formData.name}
                onFocus={() => setFocusedField('name')}
                onChange={(e) => {
                  const rawValue = e.target.value;
                  const validation = validateFullName(rawValue);

                  setFormData((current) => ({
                    ...current,
                    name: filterFullNameInput(rawValue),
                  }));

                  setNameInputError(validation.error);

                  setTouched((current) => ({
                    ...current,
                    name: true,
                  }));
                }}
                onBlur={() => {
                  setFocusedField((current) =>
                    current === 'name' ? null : current
                  );
                  setTouched((current) => ({
                    ...current,
                    name: true,
                  }));

                  const validation = validateFullName(formData.name);

                  if (!nameInputError) {
                    setNameInputError(validation.error);
                  }

                  if (validation.ok && !nameInputError) {
                    setFormData((current) => ({
                      ...current,
                      name: validation.value,
                    }));
                  }
                }}
                aria-invalid={Boolean(nameError)}
                aria-describedby={
                  nameError ? 'register-full-name-error' : undefined
                }
                className={inputCls(Boolean(nameError), nameError ? '!pr-7' : '')}
              />

              {nameError && (
                <div className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2">
                  <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)]" />
                </div>
              )}
            </div>

            {nameError && (
              <p
                id="register-full-name-error"
                role="alert"
                className="field-error-text"
              >
                {nameError}
              </p>
            )}
          </div>

          {/* Email Address */}
          <div>
            <label
              htmlFor="register-email"
              className={focusedField === 'email' ? 'focused' : undefined}
            >
              Email address
            </label>

            <div className="relative">
              <input
                id="register-email"
                type="email"
                required
                autoComplete="email"
                value={formData.email}
                aria-invalid={Boolean(emailErrorText)}
                aria-describedby={
                  emailInputError ? 'register-email-error' : undefined
                }
                onFocus={() => setFocusedField('email')}
                onChange={(e) => {
                  setFormData((current) => ({
                    ...current,
                    email: e.target.value,
                  }));

                  setEmailInputError(null);
                }}
                onBlur={() => {
                  setFocusedField((current) =>
                    current === 'email' ? null : current
                  );
                  setTouched((current) => ({
                    ...current,
                    email: true,
                  }));
                }}
                className={inputCls(
                  Boolean(emailErrorText),
                  emailErrorText ? '!pr-7' : ''
                )}
              />

              {emailErrorText && (
                <div className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2">
                  <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)]" />
                </div>
              )}
            </div>

            {emailFormatError && (
              <p className="field-error-text">
                {emailFormatError}
              </p>
            )}

            {emailInputError && (
              <p
                id="register-email-error"
                role="alert"
                className="field-error-text"
              >
                {emailInputError}
              </p>
            )}
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="register-password"
              className={focusedField === 'password' ? 'focused' : undefined}
            >
              Password
            </label>

            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={formData.password}
                onFocus={() => setFocusedField('password')}
                onChange={(e) =>
                  setFormData((current) => ({
                    ...current,
                    password: e.target.value,
                  }))
                }
                onBlur={() => {
                  setFocusedField((current) =>
                    current === 'password' ? null : current
                  );
                  setTouched((current) => ({
                    ...current,
                    password: true,
                  }));
                }}
                aria-describedby="register-password-requirements"
                className={inputCls(
                  Boolean(
                    touched.password && formData.password && !passwordValid
                  ),
                  touched.password && formData.password && !passwordValid
                    ? '!pr-14'
                    : '!pr-9'
                )}
              />

              <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {touched.password &&
                  formData.password &&
                  !passwordValid && (
                    <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)] pointer-events-none" />
                  )}

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowPassword(!showPassword)}
                  className={`auth-eye-btn flex min-h-9 items-center justify-end pl-1 pr-0.5 cursor-pointer ${
                    focusedField === 'password' ? 'focused' : ''
                  }`}
                  aria-label={
                    showPassword ? 'Hide password' : 'Show password'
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

            {/* Password Requirements */}
            {touched.password && formData.password && !passwordValid && (
              <div
                id="register-password-requirements"
                className="mt-2 py-1 space-y-1"
              >
                <p className="ui-feedback text-[var(--color-text-secondary)] mb-0.5">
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
                      <div className="w-3.5 h-3.5 rounded-full border-[1.5px] border-[var(--color-border)] flex-shrink-0" />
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
              htmlFor="register-confirm-password"
              className={
                focusedField === 'confirmPassword' ? 'focused' : undefined
              }
            >
              Confirm password
            </label>

            <div className="relative">
              <input
                id="register-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={formData.confirmPassword}
                onFocus={() => setFocusedField('confirmPassword')}
                onChange={(e) =>
                  setFormData((current) => ({
                    ...current,
                    confirmPassword: e.target.value,
                  }))
                }
                onBlur={() => {
                  setFocusedField((current) =>
                    current === 'confirmPassword' ? null : current
                  );
                  setTouched((current) => ({
                    ...current,
                    confirmPassword: true,
                  }));
                }}
                className={inputCls(
                  Boolean(
                    touched.confirmPassword &&
                      formData.confirmPassword &&
                      !confirmValid
                  ),
                  touched.confirmPassword && formData.confirmPassword
                    ? '!pr-14'
                    : '!pr-9'
                )}
              />

              <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {touched.confirmPassword &&
                  formData.confirmPassword &&
                  (confirmValid ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--auth-line-focus)] pointer-events-none" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)] pointer-events-none" />
                  ))}

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setShowConfirm(!showConfirm)}
                  className={`auth-eye-btn flex min-h-9 items-center justify-end pl-1 pr-0.5 cursor-pointer ${
                    focusedField === 'confirmPassword' ? 'focused' : ''
                  }`}
                  aria-label={
                    showConfirm ? 'Hide password' : 'Show password'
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

            {touched.confirmPassword &&
              formData.confirmPassword &&
              !confirmValid && (
                <p className="field-error-text">
                  Passwords do not match
                </p>
              )}
          </div>

          {/* Privacy Policy and Terms */}
          <div className="pt-1">
            <label className="auth-consent-label flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formData.agreeConsent}
                onChange={(e) =>
                  setFormData((current) => ({
                    ...current,
                    agreeConsent: e.target.checked,
                  }))
                }
                className="mt-0.5 w-4 h-4 rounded border-[var(--color-border)] cursor-pointer accent-[var(--field-focus)]"
              />

              <span className="ui-feedback text-[var(--color-text)] leading-relaxed">
                I agree to the{' '}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="text-[var(--color-title)] font-semibold underline hover:opacity-80"
                >
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link
                  href="/terms"
                  target="_blank"
                  className="text-[var(--color-title)] font-semibold underline hover:opacity-80"
                >
                  Terms of Use
                </Link>
                .
              </span>
            </label>
          </div>

          {/* Create Account Button */}
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full rounded-full mt-2"
          >
            {loading ? (
              <div className="flex items-center justify-center gap-2">
                <svg
                  className="animate-spin w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                >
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
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l-2.647z"
                  />
                </svg>

                <span>Creating account...</span>
              </div>
            ) : (
              <span>Create Account</span>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative flex items-center gap-3 my-4">
          <div className="flex-1 h-px bg-[var(--color-border)]" />

          <span className="ui-feedback text-[var(--color-text-secondary)] select-none">
            or register with
          </span>

          <div className="flex-1 h-px bg-[var(--color-border)]" />
        </div>

        {/* Google OAuth Button */}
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

        {lockoutSeconds > 0 && (
          <p role="alert" className="mt-2.5 text-center field-error-text">
            Temporary Security Lockout: Google sign-in is disabled. You can still create an account, then wait{' '}
            <span className="font-semibold underline">
              {Math.floor(lockoutSeconds / 60) > 0
                ? `${Math.floor(lockoutSeconds / 60)}m ${lockoutSeconds % 60}s`
                : `${lockoutSeconds}s`}
            </span>{' '}
            to sign in.
          </p>
        )}

        <p className="text-center ui-card-body pt-5">
          Already have an account?{' '}

          <Link
            href="/login"
            className="text-[var(--color-title)] font-semibold hover:underline transition-colors"
          >
            Sign in
          </Link>
        </p>
      </div>

      {/* Empty Bottom Anchor */}
      <div className="w-full max-w-sm sm:max-w-md" />
    </div>
  );
}
