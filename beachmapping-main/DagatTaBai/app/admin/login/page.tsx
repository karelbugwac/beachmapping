'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import { createClient } from '@/lib/supabase/client';
import { getSafeInternalRedirect } from '@/lib/utils/safe-redirect';
import { signOutAndClearClientState } from '@/lib/client/logout';

export default function AdminLoginPage() {
  const username = 'Administrator';
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const submittingRef = useRef(false);

  useEffect(() => {
    // Check existing session when visiting login page:
    // If already an admin, redirect straight to the dashboard;
    // otherwise clear any non-admin session.
    const checkOrClearSession = async () => {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const isAdmin =
            user.email?.toLowerCase() === 'official.dagattabai@gmail.com' ||
            user.user_metadata?.role === 'admin' ||
            user.app_metadata?.role === 'admin';
          if (isAdmin) {
            const redirect = getSafeInternalRedirect(
              new URLSearchParams(window.location.search).get('redirect'),
              '/admin/dashboard'
            );
            window.location.replace(redirect);
            return;
          }
          await signOutAndClearClientState(user.id);
        }
      } catch (error) {
        console.error('Error checking/clearing session on admin login:', error);
      }
    };

    void checkOrClearSession();
    // Focus first PIN input on mount
    setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 150);
  }, []);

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

  const loginWithPin = async (nextPin: string) => {
    if (submittingRef.current || nextPin.length !== 6) return;
    submittingRef.current = true;
    setLoading(true);

    try {
      const res = await fetch('/api/auth/pin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          pin: nextPin,
          portal: 'admin',
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Invalid 6-digit Administrator PIN.');
      }

      // Establish client-side Supabase session if needed
      const supabase = createClient();
      const { data: existingSession } = await supabase.auth.getSession();
      if (!existingSession.session) {
        if (data.accessToken && data.refreshToken) {
          const { error: setSessionError } = await supabase.auth.setSession({
            access_token: data.accessToken,
            refresh_token: data.refreshToken,
          });
          if (setSessionError) {
            console.warn('Client setSession fallback warning:', setSessionError.message);
          }
        } else if (data.tokenHash) {
          const { error: otpError } = await supabase.auth.verifyOtp({
            token_hash: data.tokenHash,
            type: 'magiclink',
          });
          if (otpError) {
            console.warn('Client verifyOtp fallback warning:', otpError.message);
          }
        }
      }

      showToast('Successful Login!', 'success');

      setTimeout(() => {
        const rawRedirect = new URLSearchParams(window.location.search).get('redirect');
        const targetRedirect =
          rawRedirect && rawRedirect !== '/admin' && rawRedirect !== '/admin/login'
            ? rawRedirect
            : '/admin/dashboard';
        const redirect = getSafeInternalRedirect(
          targetRedirect,
          '/admin/dashboard'
        );
        window.location.replace(redirect);
      }, 800);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      showToast(msg, 'error');
      submittingRef.current = false;
      setLoading(false);
      setPinDigits(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length !== 6) {
      showToast('Please enter all 6 digits of your security PIN.', 'error');
      return;
    }
    await loginWithPin(pin);
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-8 bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      {/* ── Top Page Loader Line Indicator ── */}
      {loading && (
        <div className="fixed top-0 left-0 right-0 h-1 bg-[var(--color-navy)] z-[400] animate-pulse overflow-hidden">
          <div className="h-full bg-[var(--field-focus)] w-1/2" />
        </div>
      )}

      {/* ── Main Seamless Form Area ── */}
      <div className="w-full max-w-sm sm:max-w-md py-6">
        {/* Header: Dagat Ta Bai Logo + Admin Portal */}
        <div className="flex flex-col items-center text-center mb-10">
          <Link href="/" className="inline-block transition-transform hover:scale-105 mb-4">
            <div className="relative w-16 h-16 flex items-center justify-center">
              <Image
                src="/logo.png"
                alt="Dagat Ta Bai Logo"
                width={64}
                height={64}
                style={{ width: 'auto', height: 'auto' }}
                className="h-full w-auto object-contain"
                priority
              />
            </div>
          </Link>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
            Admin Portal
          </h1>
          <p className="ui-card-body max-w-xs mx-auto mt-1.5">
            Enter your 6-digit PIN to access administrative features.
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-6">
          {/* 6-Digit PIN Fields */}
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
                  value={digit}
                  aria-label={`PIN digit ${i + 1}`}
                  onChange={(e) => handleDigitChange(i, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(i, e)}
                  onPaste={handleDigitPaste}
                  className={`w-11 h-13 sm:w-12 sm:h-14 text-center text-xl sm:text-2xl font-bold font-mono rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 ${
                    digit
                      ? 'border-[var(--field-focus)] bg-[var(--field-bg)] text-[var(--color-title)]'
                      : 'border-[var(--field-border)] bg-[var(--field-bg)] text-[var(--field-text)]'
                  }`}
                />
              ))}
            </div>

            {/* Hide/Show PIN Button */}
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="inline-flex min-h-11 items-center gap-1.5 px-3 text-[length:var(--font-btn)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors cursor-pointer"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{showPin ? 'Hide PIN' : 'Show PIN'}</span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || pin.length !== 6}
            className="btn-primary w-full rounded-full"
          >
            <span>Login</span>
          </button>
        </form>
      </div>
    </div>
  );
}
