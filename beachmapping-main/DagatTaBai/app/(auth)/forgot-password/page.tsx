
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
  const [touched, setTouched] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);

    if (!emailValid || requestInProgress.current || sent) return;

    requestInProgress.current = true;
    setLoading(true);
    setErrorMessage(null);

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
        throw new Error(
          result.error || 'Could not process your request right now.'
        );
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
    <div className="min-h-screen flex flex-col justify-between items-center px-4 py-8 bg-slate-50 dark:bg-black transition-colors duration-200">

      {/* Floating Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-5 py-3 bg-red-600 text-white rounded-full shadow-xl shadow-red-950/25 max-w-[90vw] animate-in fade-in slide-in-from-top-4 duration-300"
        >
          <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />

          <span className="text-xs sm:text-sm font-semibold tracking-wide">
            {errorMessage.charAt(0).toUpperCase() + errorMessage.slice(1)}
          </span>
        </div>
      )}

      {/* Top Navigation */}
      <div className="w-full px-4 sm:px-8 md:px-12 flex items-center justify-start">
        {!sent ? (
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-500 hover:text-brand-navy-500 dark:text-neutral-400 dark:hover:text-white transition-colors group"
          >
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span>Back to Sign In</span>
          </Link>
        ) : (
          <div className="h-6" />
        )}
      </div>

      {/* Main Area */}
      <div className="w-full max-w-sm sm:max-w-md my-auto py-6">
        {sent ? (

          /* Success View */
          <div className="py-4 text-center space-y-5">

            <div className="w-16 h-16 rounded-full border-2 border-brand-navy-500 dark:border-brand-teal-600 bg-transparent text-brand-navy-500 dark:text-brand-teal-300 flex items-center justify-center mx-auto">
              <Check className="w-8 h-8 stroke-[2.5]" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-brand-navy-500 dark:text-brand-teal-300">
                Check Your Email
              </h1>

              <p className="text-xs sm:text-sm text-slate-600 dark:text-neutral-300 leading-relaxed max-w-sm mx-auto">
                If an account exists for this email address, you will receive
                password reset instructions. Please check your inbox and spam
                folder.
              </p>
            </div>

            {/* Return Button */}
            <div className="pt-3">
              <Link
                href="/login"
                className="inline-flex items-center justify-center w-full py-3.5 bg-brand-navy-500 hover:bg-brand-navy-600 dark:bg-brand-navy-500 dark:hover:bg-brand-navy-600 text-white font-bold text-sm rounded-full transition-all duration-200 shadow-md hover:shadow-lg shadow-brand-navy-500/25 cursor-pointer"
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

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-brand-navy-500 dark:text-brand-teal-300">
                Reset Password
              </h1>

              <p className="text-xs font-display text-slate-500 dark:text-neutral-400 mt-1 font-normal leading-relaxed max-w-xs mx-auto">
                Enter your email and we&apos;ll send you instructions to reset
                your account password.
              </p>
            </div>

            {/* Forgot Password Form */}
            <form onSubmit={handleSubmit} className="space-y-5">

              <div className="space-y-1.5">
                <label
                  htmlFor="forgot-password-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-neutral-300 ml-1"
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
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched(true)}
                    aria-invalid={touched && !!email && !emailValid}
                    aria-describedby={
                      touched && email && !emailValid
                        ? 'email-error'
                        : undefined
                    }
                    className={`w-full px-5 py-3.5 pr-12 text-sm bg-white dark:bg-neutral-900 border rounded-full text-slate-900 dark:text-white caret-brand-navy-500 dark:caret-brand-teal-600 placeholder:text-transparent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#1F3F74]/30 focus:ring-1 transition-all duration-200 ${
                      touched && !emailValid && email
                        ? 'border-red-400 dark:border-red-600 focus:ring-red-500/20'
                        : 'border-[#1F3F74]/40 dark:border-[#4987BA]/40 focus:border-[#1F3F74] dark:focus:border-[#4987BA] focus:ring-[#1F3F74]/30 dark:focus:ring-[#4987BA]/30'
                    }`}
                  />

                  {touched && email && (
                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                      {emailValid ? (
                        <CheckCircle2 className="w-4 h-4 text-brand-navy-500 dark:text-brand-teal-300" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-500" />
                      )}
                    </div>
                  )}
                </div>

                {touched && email && !emailValid && (
                  <p
                    id="email-error"
                    className="text-[11px] text-red-500 ml-2"
                  >
                    Please enter a valid email address.
                  </p>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || sent}
                className="group w-full py-3.5 mt-2 bg-brand-navy-500 hover:bg-brand-navy-600 dark:bg-brand-navy-500 dark:hover:bg-brand-navy-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-full transition-all duration-200 shadow-md hover:shadow-lg shadow-brand-navy-500/25 flex items-center justify-center cursor-pointer"
              >
                {loading ? 'Sending link...' : 'Send Reset Link'}
              </button>

            </form>

            {/* Sign In Link */}
            <p className="text-center text-sm text-slate-600 dark:text-neutral-400 pt-5">
              Remember your password?{' '}

              <Link
                href="/login"
                className="text-brand-navy-500 dark:text-brand-teal-300 font-bold hover:underline transition-colors"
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
