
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
  const nameError = nameInputError || nameValidation.error;

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    formData.email.trim()
  );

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
  const inputCls = (
    fieldTouched: boolean,
    isValid: boolean,
    hasValue: boolean
  ) =>
    `w-full px-5 py-3.5 text-sm bg-white dark:bg-neutral-900 border rounded-full text-slate-900 dark:text-white caret-brand-navy-500 dark:caret-brand-teal-600 placeholder:text-transparent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#1F3F74]/30 focus:ring-1 transition-all duration-200 ${
      fieldTouched && !isValid && hasValue
        ? 'border-red-400 dark:border-red-600 focus:ring-red-500/20'
        : 'border-[#1F3F74]/40 dark:border-[#4987BA]/40 focus:border-[#1F3F74] dark:focus:border-[#4987BA] focus:ring-[#1F3F74]/30 dark:focus:ring-[#4987BA]/30'
    }`;

  return (
    <div className="min-h-screen flex flex-col justify-between items-center px-4 py-8 bg-white dark:bg-black transition-colors duration-200">

      {/* Top Navigation */}
      <div className="w-full px-4 sm:px-8 md:px-12 flex items-center justify-start">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-display font-medium text-slate-500 hover:text-brand-navy-500 dark:text-neutral-400 dark:hover:text-white transition-colors group"
        >
          <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          <span>Back to Home</span>
        </Link>
      </div>

      {/* Main Registration Area */}
      <div className="w-full max-w-sm sm:max-w-md my-auto py-4">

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

          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-brand-navy-500 dark:text-brand-teal-300">
            Join the Coast
          </h1>

          <p className="text-xs font-display text-slate-500 dark:text-neutral-400 mt-1 font-normal leading-relaxed max-w-xs mx-auto">
            Discover. Explore. Experience Binongkalan.
          </p>
        </div>

        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Full Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="register-full-name"
              className="block text-xs font-display font-semibold text-slate-700 dark:text-neutral-300 ml-1"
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
                className={inputCls(
                  Boolean(nameError),
                  nameValid,
                  !!formData.name
                )}
              />

              {nameError && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  <AlertCircle className="w-4 h-4 text-red-500" />
                </div>
              )}
            </div>

            {nameError && (
              <p
                id="register-full-name-error"
                role="alert"
                className="text-[11px] text-red-600 flex items-center gap-1 mt-1 ml-2"
              >
                <AlertCircle className="w-3 h-3 flex-shrink-0" />
                {nameError}
              </p>
            )}
          </div>

          {/* Email Address */}
          <div className="space-y-1.5">
            <label
              htmlFor="register-email"
              className="block text-xs font-display font-semibold text-slate-700 dark:text-neutral-300 ml-1"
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
                aria-invalid={Boolean(
                  emailInputError ||
                  (touched.email && formData.email && !emailValid)
                )}
                aria-describedby={
                  emailInputError ? 'register-email-error' : undefined
                }
                onChange={(e) => {
                  setFormData((current) => ({
                    ...current,
                    email: e.target.value,
                  }));

                  setEmailInputError(null);
                }}
                onBlur={() =>
                  setTouched((current) => ({
                    ...current,
                    email: true,
                  }))
                }
                className={inputCls(
                  touched.email || Boolean(emailInputError),
                  emailValid && !emailInputError,
                  !!formData.email
                )}
              />

              {touched.email && formData.email && !emailValid && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  <AlertCircle className="w-4 h-4 text-red-500" />
                </div>
              )}
            </div>

            {touched.email && formData.email && !emailValid && (
              <p className="text-[11px] text-red-500 flex items-center gap-1 mt-1 ml-2">
                <AlertCircle className="w-3 h-3 flex-shrink-0" />
                Please enter a valid email address
              </p>
            )}

            {emailInputError && (
              <p
                id="register-email-error"
                role="alert"
                className="text-[11px] text-red-600 flex items-center gap-1 mt-1 ml-2"
              >
                <AlertCircle className="w-3 h-3 flex-shrink-0" />
                {emailInputError}
              </p>
            )}
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <label
              htmlFor="register-password"
              className="block text-xs font-display font-semibold text-slate-700 dark:text-neutral-300 ml-1"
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
                onChange={(e) =>
                  setFormData((current) => ({
                    ...current,
                    password: e.target.value,
                  }))
                }
                onBlur={() =>
                  setTouched((current) => ({
                    ...current,
                    password: true,
                  }))
                }
                aria-describedby="register-password-requirements"
                className={`w-full pl-5 pr-12 py-3.5 text-sm bg-white dark:bg-neutral-900 border rounded-full text-slate-900 dark:text-white caret-brand-navy-500 dark:caret-brand-teal-600 placeholder:text-transparent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#1F3F74]/30 focus:ring-1 transition-all duration-200 ${
                  touched.password && !passwordValid && formData.password
                    ? 'border-red-400 dark:border-red-600 focus:ring-red-500/20'
                    : 'border-[#1F3F74]/40 dark:border-[#4987BA]/40 focus:border-[#1F3F74] dark:focus:border-[#4987BA] focus:ring-[#1F3F74]/30 dark:focus:ring-[#4987BA]/30'
                }`}
              />

              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {touched.password &&
                  formData.password &&
                  !passwordValid && (
                    <AlertCircle className="w-4 h-4 text-red-500" />
                  )}

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-1 rounded-full text-slate-500 dark:text-neutral-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-neutral-800 transition-colors"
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
                className="mt-1.5 px-3 py-1.5 space-y-1"
              >
                <p className="text-[10px] font-semibold text-slate-600 dark:text-neutral-400 mb-0.5">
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
                      <CheckCircle2 className="w-3 h-3 text-brand-navy-500 dark:text-brand-teal-300 flex-shrink-0" />
                    ) : (
                      <div className="w-3.5 h-3.5 rounded-full border-[1.5px] border-slate-300 dark:border-neutral-600 flex-shrink-0" />
                    )}

                    <span
                      className={`text-[10px] ${
                        item.check
                          ? 'text-brand-navy-500 dark:text-brand-teal-300 font-medium'
                          : 'text-slate-500 dark:text-neutral-400'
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
          <div className="space-y-1.5">
            <label
              htmlFor="register-confirm-password"
              className="block text-xs font-display font-semibold text-slate-700 dark:text-neutral-300 ml-1"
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
                onChange={(e) =>
                  setFormData((current) => ({
                    ...current,
                    confirmPassword: e.target.value,
                  }))
                }
                onBlur={() =>
                  setTouched((current) => ({
                    ...current,
                    confirmPassword: true,
                  }))
                }
                className={`w-full pl-5 pr-12 py-3.5 text-sm bg-white dark:bg-neutral-900 border rounded-full text-slate-900 dark:text-white caret-brand-navy-500 dark:caret-brand-teal-600 placeholder:text-transparent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#1F3F74]/30 focus:ring-1 transition-all duration-200 ${
                  touched.confirmPassword &&
                  !confirmValid &&
                  formData.confirmPassword
                    ? 'border-red-400 dark:border-red-600 focus:ring-red-500/20'
                    : 'border-[#1F3F74]/40 dark:border-[#4987BA]/40 focus:border-[#1F3F74] dark:focus:border-[#4987BA] focus:ring-[#1F3F74]/30 dark:focus:ring-[#4987BA]/30'
                }`}
              />

              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {touched.confirmPassword &&
                  formData.confirmPassword &&
                  (confirmValid ? (
                    <CheckCircle2 className="w-4 h-4 text-brand-navy-500 dark:text-brand-teal-300" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-500" />
                  ))}

                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="p-1 rounded-full text-slate-500 dark:text-neutral-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-neutral-800 transition-colors"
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
                <p className="text-[11px] text-red-500 flex items-center gap-1 mt-1 ml-2">
                  <AlertCircle className="w-3 h-3 flex-shrink-0" />
                  Passwords do not match
                </p>
              )}
          </div>

          {/* Privacy Policy and Terms */}
          <div className="pt-1 px-1">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formData.agreeConsent}
                onChange={(e) =>
                  setFormData((current) => ({
                    ...current,
                    agreeConsent: e.target.checked,
                  }))
                }
                className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-neutral-700 text-brand-navy-500 focus:ring-brand-teal-400/30 cursor-pointer accent-brand-navy-500"
              />

              <span className="text-[11px] font-display text-slate-600 dark:text-neutral-400 leading-relaxed">
                I agree to the{' '}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="text-brand-navy-500 dark:text-brand-teal-300 font-semibold underline hover:opacity-80"
                >
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link
                  href="/terms"
                  target="_blank"
                  className="text-brand-navy-500 dark:text-brand-teal-300 font-semibold underline hover:opacity-80"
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
            disabled={loading || !nameValid}
            className="group relative w-full py-3.5 mt-2 bg-brand-navy-500 hover:bg-brand-navy-600 dark:bg-brand-navy-500 dark:hover:bg-brand-navy-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-display uppercase tracking-[0.14em] font-medium text-xs sm:text-sm rounded-full transition-all duration-200 shadow-md hover:shadow-lg shadow-brand-navy-500/25 flex items-center justify-center cursor-pointer"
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
          <div className="flex-1 h-px bg-[#1F3F74]/15 dark:bg-[#4987BA]/20" />

          <span className="text-xs text-slate-400 dark:text-neutral-500 font-display font-normal select-none">
            or register with
          </span>

          <div className="flex-1 h-px bg-[#1F3F74]/15 dark:bg-[#4987BA]/20" />
        </div>

        {/* Google OAuth Button */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading || lockoutSeconds > 0}
          className="w-full py-3.5 px-5 bg-white dark:bg-neutral-900 border border-[#1F3F74]/40 dark:border-[#4987BA]/40 hover:bg-white dark:hover:bg-neutral-900 disabled:opacity-50 disabled:cursor-not-allowed rounded-full text-slate-700 dark:text-neutral-200 text-xs sm:text-sm font-display font-medium tracking-wide transition-all duration-200 flex items-center justify-center gap-3 shadow-2xs hover:shadow-xs cursor-pointer"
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
          <p role="alert" className="mt-2.5 text-center text-[11px] font-medium text-amber-700 dark:text-amber-400">
            Temporary Security Lockout: Google sign-in is disabled. You can still create an account, then wait{' '}
            <span className="font-bold underline">
              {Math.floor(lockoutSeconds / 60) > 0
                ? `${Math.floor(lockoutSeconds / 60)}m ${lockoutSeconds % 60}s`
                : `${lockoutSeconds}s`}
            </span>{' '}
            to sign in.
          </p>
        )}

        {/* ── Link to Login (Line above completely removed) ── */}
        <p className="text-center text-sm font-display text-slate-600 dark:text-neutral-400 pt-5">
          Already have an account?{' '}

          <Link
            href="/login"
            className="text-brand-navy-500 dark:text-brand-teal-300 font-bold hover:underline transition-colors"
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
