'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Mail,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { clearToasts } from '@/components/ui/feedback-toasts';
import { getSafeInternalRedirect } from '@/lib/utils/safe-redirect';

export default function OwnerLoginPage() {
  const router = useRouter();

  // Step 1: email, Step 2: pin & certification
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailError, setEmailError] = useState('');

  // Step 2 PIN state
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState('');
  const [loading, setLoading] = useState(false);
  const [suspensionInfo, setSuspensionInfo] = useState<{ reason: string | null; reasontype: string | null; suspendeduntil: string | null } | null>(null);

  // Floating toast message state (Centered, solid green/red, white text, 5s duration, NO "x")
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Auto-dismiss floating toast after 5 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Check URL params if redirected because account is disabled, or enforce portal role if already signed in
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get('error');
    if (err === 'account_disabled' || err === 'account_suspended') {
      clearToasts();
      setToast(null);
      void createClient().auth.signOut().catch(() => {});
      setSuspensionInfo({
        reason: params.get('reason') || null,
        reasontype: params.get('reasontype') || null,
        suspendeduntil: params.get('suspendeduntil') || null,
      });
      window.history.replaceState({}, '', '/owner/login');
      return;
    }

    fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.user) return;
        const role = data.user.role;
        if (role === 'beach_owner' || role === 'beach_manager') {
          window.location.replace('/owner/dashboard');
          return;
        }
        window.location.replace('/unauthorized');
      })
      .catch(() => {});
  }, []);

  // Focus on first pin input when moving to step 2
  useEffect(() => {
    if (step === 2) {
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 100);
    }
  }, [step]);

  // Email validation helper
  const validateEmail = (val: string): boolean => {
    const trimmed = val.trim();
    if (!trimmed) {
      setEmailError('Email address is required.');
      return false;
    }
    if (!trimmed.includes('@')) {
      setEmailError('Email address is missing "@".');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setEmailError('Please enter a valid email address (e.g., owner@example.com).');
      return false;
    }
    setEmailError('');
    return true;
  };

  const handleProceedToPin = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailTouched(true);
    if (!validateEmail(email)) {
      return;
    }
    setStep(2);
    setPinDigits(['', '', '', '', '', '']);
    setPinError('');
  };

  const handleDigitChange = (index: number, value: string) => {
    const cleaned = value.replace(/\D/g, '');

    if (!cleaned) {
      const next = [...pinDigits];
      next[index] = '';
      setPinDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      const next = [...pinDigits];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setPinDigits(next);
      const nextFocus = Math.min(chars.length, 5);
      inputRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...pinDigits];
    next[index] = cleaned[0];
    setPinDigits(next);

    if (cleaned[0] && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!pinDigits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;

    const next = [...pinDigits];
    pasted.split('').forEach((c, i) => {
      next[i] = c;
    });
    setPinDigits(next);
    const nextFocus = Math.min(pasted.length, 5);
    inputRefs.current[nextFocus]?.focus();
  };

  const pin = pinDigits.join('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');

    if (pin.length !== 6) {
      setPinError('Please enter all 6 digits of your security PIN.');
      setToast({ type: 'error', message: 'Please enter all 6 digits of your security PIN.' });
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/pin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          pin,
          portal: 'owner',
        }),
      });

      const data = await res.json();

      if (data.code === 'ACCOUNT_SUSPENDED' || data.code === 'ACCOUNT_DISABLED') {
        clearToasts();
        setToast(null);
        void createClient().auth.signOut().catch(() => {});
        setSuspensionInfo({ reason: data.reason || null, reasontype: data.reasontype || null, suspendeduntil: data.suspendeduntil || null });
        setPinError('');
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || 'Invalid 6-digit PIN. Please check your credentials.');
      }

      const supabase = createClient();
      const { data: existingSession } = await supabase.auth.getSession();
      if (!existingSession.session) {
        if (data.accessToken && data.refreshToken) {
          const { error: setSessionError } = await supabase.auth.setSession({
            access_token: data.accessToken,
            refresh_token: data.refreshToken,
          });
          if (setSessionError) {
            console.warn('Client owner setSession warning:', setSessionError.message);
          }
        } else if (data.tokenHash) {
          const { error: otpError } = await supabase.auth.verifyOtp({
            token_hash: data.tokenHash,
            type: 'magiclink',
          });
          if (otpError) {
            console.warn('Client owner verifyOtp warning:', otpError.message);
          }
        }
      }

      // Success floating toast (Center aligned, green background, white text, 5s duration, NO "x")
      setToast({
        type: 'success',
        message: 'Login successfully!',
      });

      setTimeout(() => {
        const redirect = getSafeInternalRedirect(
          new URLSearchParams(window.location.search).get('redirect') || data.redirect,
          '/owner/dashboard'
        );
        router.push(data.resetPinRequired ? '/owner/reset-pin' : redirect);
      }, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Login failed. Please try again.';
      setPinError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-8 bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      
      {/* ── Floating Message Banner ── */}
      {toast && (
        <div
          className={`fixed top-6 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 px-4 py-2.5 rounded-full shadow-2xl text-center text-[length:var(--font-feedback)] font-medium text-white ${
            toast.type === 'success' ? 'bg-emerald-700' : 'bg-rose-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-white flex-shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 text-white flex-shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0">{toast.message}</span>
        </div>
      )}

      <main className="w-full max-w-sm sm:max-w-md py-6">
        <header className="flex flex-col items-center text-center mb-10">
          <div className="relative w-16 h-16 flex items-center justify-center mb-4">
            <Image
              src="/logo.png"
              alt="Dagat Ta Bai logo"
              width={64}
              height={64}
              style={{ width: 'auto', height: 'auto' }}
              className="object-contain"
              priority
            />
          </div>
          <h1 className="tracking-tight">
            Beach Owner Portal
          </h1>
          <p className="max-w-xs mx-auto mt-2">
            {step === 1
              ? 'Enter your registered establishment email address to begin.'
              : 'Enter your 6-digit PIN to access your beach management features.'}
          </p>
        </header>

          {/* ── STEP 1: Application Email ── */}
          {step === 1 && (
            <form onSubmit={handleProceedToPin} className="space-y-6" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="owner-email"
                  className="ui-label"
                >
                  Email <span className="text-[var(--color-danger)]">*</span>
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]" aria-hidden="true" />
                  <input
                    id="owner-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailTouched) validateEmail(e.target.value);
                    }}
                    onBlur={() => {
                      setEmailTouched(true);
                      validateEmail(email);
                    }}
                    placeholder="resort.owner@example.com"
                    className={`ui-field !pl-10 ${
                      emailError ? '!border-[var(--color-danger)]' : ''
                    }`}
                  />
                </div>

                {emailError && (
                  <p role="alert" className="ui-feedback text-[var(--color-danger)] mt-1 ml-1">
                    {emailError}
                  </p>
                )}

                {suspensionInfo && (
                  <div role="alert" className="mt-3 rounded-xl ui-feedback-error p-3">
                    <p className="font-semibold">Your account has been suspended.</p>
                    {suspensionInfo.reasontype && <p className="mt-1 font-medium">Category: {suspensionInfo.reasontype}</p>}
                    {suspensionInfo.reason && <p className="mt-1 whitespace-pre-wrap">Reason: {suspensionInfo.reason}</p>}
                    <p className="mt-1">
                      This restriction is in effect {suspensionInfo.suspendeduntil ? `until ${new Date(suspensionInfo.suspendeduntil).toLocaleDateString()}` : 'until further notice'}.
                    </p>
                    <Link href="/contact" className="mt-2 inline-block font-semibold underline">Contact us</Link>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="btn-primary w-full"
              >
                <span>Proceed</span>
              </button>
            </form>
          )}

          {/* ── STEP 2: 6-Digit PIN ── */}
          {step === 2 && (
            <form onSubmit={handleLogin} className="space-y-6" noValidate>
              <div className="space-y-3">
                <div className="flex justify-center items-center gap-2 sm:gap-2.5">
                  {pinDigits.map((digit, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        inputRefs.current[i] = el;
                      }}
                      type={showPin ? 'text' : 'password'}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={1}
                      required
                      aria-label={`PIN digit ${i + 1}`}
                      value={digit}
                      onChange={(e) => handleDigitChange(i, e.target.value)}
                      onKeyDown={(e) => handleDigitKeyDown(i, e)}
                      onPaste={handleDigitPaste}
                      className={`w-11 h-13 sm:w-12 sm:h-14 text-center text-[length:var(--font-input)] font-bold font-mono rounded-xl border transition-colors ${
                        digit
                          ? 'border-[var(--field-focus)] bg-[var(--field-bg)] text-[var(--color-title)]'
                          : 'border-[var(--field-border)] bg-[var(--field-bg)] text-[var(--field-text)]'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPin(!showPin)}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 px-3 text-[length:var(--font-button)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors cursor-pointer"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                    <span>{showPin ? 'Hide PIN' : 'Show PIN'}</span>
                  </button>
                </div>

                {pinError && (
                  <p role="alert" className="ui-feedback text-[var(--color-danger)] text-center">
                    {pinError}
                  </p>
                )}
                {suspensionInfo && (
                  <div role="alert" className="mt-3 rounded-xl ui-feedback-error p-3">
                    <p className="font-semibold">Your account has been suspended.</p>
                    {suspensionInfo.reasontype && <p className="mt-1 font-medium">Category: {suspensionInfo.reasontype}</p>}
                    {suspensionInfo.reason && <p className="mt-1 whitespace-pre-wrap">Reason: {suspensionInfo.reason}</p>}
                    <p className="mt-1">
                      This restriction is in effect {suspensionInfo.suspendeduntil ? `until ${new Date(suspensionInfo.suspendeduntil).toLocaleDateString()}` : 'until further notice'}.
                    </p>
                    <Link href="/contact" className="mt-2 inline-block font-semibold underline">Contact us</Link>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Login</span>
                )}
              </button>
            </form>
          )}
        <div className="mt-5 text-center">
          {step === 2 && (
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setPinDigits(['', '', '', '', '', '']);
                setPinError('');
              }}
              className="min-h-11 px-3 text-[length:var(--font-button)] font-medium text-[var(--color-title)] hover:underline cursor-pointer"
            >
              Use a different email
            </button>
          )}
        </div>
      </main>

      <div className="text-center ui-card-body text-[var(--color-text-secondary)] pt-6">
        <p className="ui-card-body">© 2026 Dagat Ta Bai. All rights reserved.</p>
      </div>

    </div>
  );
}
