
'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Check, CheckCircle2, AlertCircle, ChevronLeft } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [focused, setFocused] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const requestInProgress = useRef(false);

  // Auto-dismiss floating error banner after 5 seconds
  useEffect(() => {
    if (errorMessage) {
      const timer = setTimeout(() => {
        setErrorMessage(null);
      }, 5000);

      return () => clearTimeout(timer);
    }
  }, [errorMessage]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const emailErrorText =
    touched && email && !emailValid
      ? 'Please enter a valid email address.'
      : submitted && !email.trim()
      ? 'Please enter your email address.'
      : serverError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setTouched(true);

    if (!emailValid || requestInProgress.current || sent) return;

    requestInProgress.current = true;
    setLoading(true);
    setErrorMessage(null);
    setServerError(null);

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: email.trim() }),
      });

      const result = await response.json();

      if (!response.ok) {
        const errMsg = result.error || 'Could not process your request right now.';
        if (response.status === 404) {
          setServerError(errMsg);
          return;
        }
        throw new Error(errMsg);
      }

      setSent(true);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to send recovery email';

      setErrorMessage(msg);
    } finally {
      requestInProgress.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="auth-page min-h-screen flex flex-col justify-between items-center py-8 bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">

      {/* Floating Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-5 py-3 bg-rose-700 text-white rounded-full shadow-xl max-w-[90vw]"
        >
          <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />

          <span className="text-[length:var(--font-feedback)] font-medium">
            {errorMessage.charAt(0).toUpperCase() + errorMessage.slice(1)}
          </span>
        </div>
      )}

      {/* Top Navigation */}
      <div className="w-full px-5 md:px-8 lg:px-12 flex items-center justify-start">
        {!sent ? (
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
        {sent ? (

          /* Success View */
          <div className="py-4 text-center space-y-5">

            <Check className="w-10 h-10 stroke-[2.5] text-[var(--color-success)] mx-auto" aria-hidden="true" />

            <div className="space-y-2">
              <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
                Recovery Email Sent
              </h1>

              <p className="text-[length:var(--font-body)] leading-[1.6] text-[var(--color-text)] max-w-sm mx-auto">
                We&apos;ve sent password reset instructions to your email address.
                Please check your inbox and spam folder.
              </p>
            </div>

            {/* Return Button */}
            <div className="pt-3">
              <Link
                href="/login"
                className="btn-primary w-full rounded-full"
              >
                Return to Sign In
              </Link>
            </div>

          </div>
        ) : (

          /* Initial Form View */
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
                Reset Password
              </h1>

              <p className="ui-card-body mt-1.5 max-w-xs mx-auto">
                Enter your email and we&apos;ll send you instructions to reset
                your account password.
              </p>
            </div>

            {/* Forgot Password Form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-6">

              <div>
                <label
                  htmlFor="forgot-password-email"
                  className={focused ? 'focused' : undefined}
                >
                  Email address
                </label>

                <div className="relative">
                  <input
                    id="forgot-password-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onFocus={() => setFocused(true)}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (serverError) setServerError(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    onBlur={() => {
                      setFocused(false);
                      setTouched(true);
                    }}
                    aria-invalid={Boolean(emailErrorText)}
                    aria-describedby={emailErrorText ? 'email-error' : undefined}
                    className={`field-underline ${
                      emailErrorText
                        ? '!pr-7 error'
                        : touched && email && emailValid
                        ? '!pr-7'
                        : ''
                    }`}
                  />

                  {(emailErrorText || (touched && email && emailValid)) && (
                    <div className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2">
                      {emailErrorText ? (
                        <AlertCircle className="w-4 h-4 text-[var(--auth-line-error)]" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-[var(--auth-line-focus)]" />
                      )}
                    </div>
                  )}
                </div>

                {emailErrorText && (
                  <p id="email-error" className="field-error-text">
                    {emailErrorText}
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || sent}
                className="btn-primary w-full rounded-full mt-2"
              >
                {loading ? (
                  <div className="flex items-center justify-center gap-2">
                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Sending link...</span>
                  </div>
                ) : (
                  <span>Send Reset Link</span>
                )}
              </button>

            </form>

            {/* Sign In Link */}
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
