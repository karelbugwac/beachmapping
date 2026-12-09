'use client';

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import { createClient } from '@/lib/supabase/client';
import { getSafeInternalRedirect } from '@/lib/utils/safe-redirect';
import { isPublicPortalDeployment } from '@/lib/security/portal-mode';

export default function AdminLoginPage() {
  const username = 'Administrator';
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (isPublicPortalDeployment()) {
      window.location.replace('/403');
      return;
    }

    let active = true;
    // Check existing session when visiting login page:
    // If already an admin, redirect straight to the dashboard;
    // otherwise deny access via /403 without logging out their current session.
    const checkOrClearSession = async () => {
      try {
        const response = await fetch('/api/auth/session', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!response.ok) {
          if (active) setCheckingSession(false);
          return;
        }
        const { user } = await response.json();
        if (user) {
          if (user.role === 'admin') {
            const redirect = getSafeInternalRedirect(
              new URLSearchParams(window.location.search).get('redirect'),
              '/admin/dashboard'
            );
            window.location.replace(redirect);
            return;
          }
          window.location.replace('/403');
          return;
        }
      } catch (error) {
        console.error('Error checking session on admin login:', error);
      }
      if (active) {
        setCheckingSession(false);
        setTimeout(() => {
          inputRefs.current[0]?.focus();
        }, 150);
      }
    };

    void checkOrClearSession();
    return () => {
      active = false;
    };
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

      // Replace any prior lower-privilege client session with the verified admin session.
      const supabase = createClient();
      if (data.accessToken && data.refreshToken) {
        const { error: setSessionError } = await supabase.auth.setSession({
          access_token: data.accessToken,
          refresh_token: data.refreshToken,
        });
        if (setSessionError) throw setSessionError;
      } else {
        throw new Error('The administrator session could not be established.');
      }

      const sessionResponse = await fetch('/api/auth/session', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const sessionData = sessionResponse.ok ? await sessionResponse.json() : null;
      if (sessionData?.user?.role !== 'admin') {
        await supabase.auth.signOut({ scope: 'local' });
        throw new Error('This account is not authorized for the administrator portal.');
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

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)]" aria-busy="true" aria-label="Checking session" />
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-8 bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      <div className="w-full max-w-sm sm:max-w-md py-6">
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
                  className={`w-11 h-[52px] sm:w-12 sm:h-14 text-center text-xl sm:text-2xl font-bold font-mono rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 ${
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
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>Login</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
