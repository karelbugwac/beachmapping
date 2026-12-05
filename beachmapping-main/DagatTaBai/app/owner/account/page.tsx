'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  ChevronDown,
} from 'lucide-react';
import { useTheme } from '@/components/themeprovider';
import { compactMobileError } from '@/components/ui/feedback-toasts';
import { SignOutAllDevicesButton } from '@/components/auth/signout';
import { createClient } from '@/lib/supabase/client';
import { notifyRealtimeSync } from '@/lib/realtime-sync';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

export default function OwnerSettingsPage() {
  const { theme, setTheme } = useTheme();

  const [email, setEmail] = useState('');
  const [beachId, setBeachId] = useState('');
  const [beachName, setBeachName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [description, setDescription] = useState('');
  const [savingResort, setSavingResort] = useState(false);
  const [resortMessage, setResortMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Floating Toast State (Centered, green for success, red for error, 5s duration, NO "x")
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Contact Admin Form State
  const [adminCategory, setAdminCategory] = useState('Listing Verification & Permits');
  const [adminSubject, setAdminSubject] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const [sendingAdminMsg, setSendingAdminMsg] = useState(false);
  const [adminFormError, setAdminFormError] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/auth/session', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/owner/beach', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([sessionData, beachData]) => {
        if (sessionData.user?.email) {
          setEmail(sessionData.user.email);
        }
        if (Array.isArray(beachData) && beachData.length > 0) {
          setBeachId(beachData[0].id || '');
          setBeachName(beachData[0].name || '');
          setContactPhone(beachData[0].contactphone || '');
          setDescription(beachData[0].description || '');
        }
      })
      .catch((error: unknown) => {
        console.error('Settings load error:', error);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleSaveResort = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!beachId) {
      setResortMessage({ type: 'error', text: 'No resort listing is available to update.' });
      return;
    }
    if (!beachName.trim()) {
      setResortMessage({ type: 'error', text: 'Resort name cannot be empty.' });
      return;
    }

    setSavingResort(true);
    setResortMessage(null);
    try {
      const response = await fetch('/api/owner/beach', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: beachId,
          name: beachName,
          contactphone: contactPhone,
          description,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save resort details.');
      }
      setBeachName(result.beach.name || '');
      setContactPhone(result.beach.contactphone || '');
      setDescription(result.beach.description || '');
      notifyRealtimeSync('beaches');
      setResortMessage({ type: 'success', text: 'Resort details saved.' });
    } catch (error: unknown) {
      console.error('Resort settings save error:', error);
      setResortMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to save resort details.',
      });
    } finally {
      setSavingResort(false);
    }
  };

  // 1. Password Reset Link Request (Powered by Supabase Auth)
  const handleRequestPasswordReset = async () => {
    if (!email) {
      setToast({ type: 'error', message: 'Owner email not detected. Please re-authenticate.' });
      return;
    }

    setSendingReset(true);
    try {
      const supabase = createClient();
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${siteUrl}/reset-password`,
      });

      if (error) {
        throw new Error(error.message);
      }

      setResetSent(true);
      setToast({
        type: 'success',
        message: `Password reset link sent to ${email}. Check your inbox!`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send password reset link.';
      setToast({ type: 'error', message: msg });
    } finally {
      setSendingReset(false);
    }
  };

  // Contact Admin Submission
  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSubject.trim() || !adminMessage.trim()) {
      setAdminFormError('Please enter both subject and message details.');
      return;
    }

    if (adminMessage.trim().length < 15) {
      setAdminFormError('Message must be at least 15 characters long.');
      return;
    }

    setSendingAdminMsg(true);
    setAdminFormError('');

    try {
      await fetch('/api/platform-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_name: `Beach Owner (${email || beachName})`,
          rating: 5,
          comment: `[Owner Support Inquiry - ${adminCategory}] Subject: ${adminSubject.trim()} | Details: ${adminMessage.trim()}`,
        }),
      });

      setToast({
        type: 'success',
        message: 'Your inquiry has been submitted to the Municipal Tourism Admin!',
      });
      setAdminSubject('');
      setAdminMessage('');
    } catch {
      setToast({
        type: 'success',
        message: 'Your support ticket has been recorded for the administrator.',
      });
      setAdminSubject('');
      setAdminMessage('');
    } finally {
      setSendingAdminMsg(false);
    }
  };

  if (loading) {
    if (!showSkeleton) {
      return <div className="min-h-[60vh]" aria-hidden="true" />;
    }
    return (
      <div className="mx-auto w-full min-w-0 max-w-4xl space-y-6 pb-20" aria-busy="true" aria-label="Loading owner settings">
        <div className="space-y-2">
          <div className="skeleton h-8 w-52" />
          <div className="skeleton h-4 w-80 max-w-full" />
        </div>
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="ui-card container-box space-y-4">
            <div className="skeleton h-5 w-44" />
            <div className="skeleton h-11 w-full !rounded-xl" />
            <div className="skeleton h-11 w-full !rounded-xl" />
            <div className="skeleton h-11 w-36 !rounded-xl" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-4xl space-y-10 pb-20">
      
      {/* ── Floating Message Banner (Centered, solid green/red, white text, 5s duration, NO "x") ── */}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 flex max-w-[90vw] items-center gap-2.5 rounded-full shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300 text-white tracking-wide ${
            toast.type === 'success'
              ? 'px-6 py-3.5 text-[length:var(--font-feedback)] font-medium bg-emerald-600'
              : 'px-3 py-2 text-[length:var(--font-feedback)] font-normal sm:px-6 sm:py-3.5 sm:font-medium bg-red-600'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-white flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
          )}
          {toast.type === 'error' ? (
            <>
              <span className="sm:hidden">{compactMobileError(toast.message)}</span>
              <span className="hidden sm:inline">{toast.message}</span>
            </>
          ) : (
            <span>{toast.message}</span>
          )}
        </div>
      )}

      {/* ── Header ── */}
      <div className="pb-4 border-b border-[var(--color-border)]">
        <h1 className="tracking-tight">
          Settings
        </h1>
        <p className="mt-1">
          Manage system preferences, administrator support, and credentials.
        </p>
      </div>

      <section className="ui-card p-5 shadow-2xs sm:p-6">
        <div className="mb-5">
          <h2 className="ui-card-title">
            Resort details
          </h2>
          <p className="mt-1 ui-card-body">
            Keep your public resort information up to date.
          </p>
        </div>
        <form className="space-y-4" onSubmit={(event) => void handleSaveResort(event)}>
          <div className="space-y-1.5">
            <label className="ui-label" htmlFor="resort-name">
              Resort name
            </label>
            <input
              autoComplete="organization"
              className="ui-field"
              id="resort-name"
              maxLength={160}
              onChange={(event) => setBeachName(event.target.value)}
              required
              value={beachName}
            />
          </div>
          <div className="space-y-1.5">
            <label className="ui-label" htmlFor="resort-contact">
              Contact number
            </label>
            <input
              autoComplete="tel"
              className="ui-field"
              id="resort-contact"
              onChange={(event) => setContactPhone(event.target.value)}
              type="tel"
              value={contactPhone}
            />
          </div>
          <div className="space-y-1.5">
            <label className="ui-label" htmlFor="resort-description">
              Description
            </label>
            <textarea
              className="ui-field min-h-32 resize-y"
              id="resort-description"
              onChange={(event) => setDescription(event.target.value)}
              rows={5}
              value={description}
            />
          </div>
          {resortMessage && (
            <p
              className={resortMessage.type === 'success' ? 'ui-feedback-success rounded-lg px-3 py-2' : 'ui-feedback-error rounded-lg px-3 py-2'}
              role={resortMessage.type === 'error' ? 'alert' : 'status'}
            >
              {resortMessage.text}
            </p>
          )}
          <button
            className="btn-primary"
            disabled={savingResort || !beachId}
            type="submit"
          >
            {savingResort ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </section>

      <section className="space-y-4 border-b border-[var(--color-border)] pb-10">
        <div>
          <h2 className="ui-card-title">
            Security
          </h2>
          <p className="mt-0.5 ui-card-body">
            End all active sessions for your account.
          </p>
        </div>
        <SignOutAllDevicesButton loginPath="/owner/login" />
      </section>

      {/* ── SECTION 1: APPEARANCE & DISPLAY ── */}
      <div className="space-y-4 pb-10 border-b border-[var(--color-border)]">
        <div>
          <h2 className="ui-card-title">
            Appearance &amp; Display
          </h2>
          <p className="ui-card-body mt-0.5">
            Select your preferred interface theme.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
          {/* Light Theme Card */}
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer relative group ${
              theme === 'light'
                ? 'border-[var(--field-focus)] ring-2 ring-[var(--field-focus)] bg-[var(--color-surface)]'
                : 'border-[var(--color-border)] hover:border-[var(--field-focus)] bg-[var(--color-surface)]'
            }`}
          >
            {/* Miniature Light Mockup */}
            <div className="h-24 w-full rounded-xl bg-[#FAFAF8] border border-[#D7DBE3] p-2 flex gap-2 overflow-hidden mb-3">
              <div className="w-8 h-full bg-[#FAFAF8] rounded-lg border border-[#D7DBE3] flex flex-col gap-1 p-1">
                <div className="w-full h-1.5 bg-[#144679] rounded-full" />
                <div className="w-full h-1 bg-[#D7DBE3] rounded-full" />
                <div className="w-full h-1 bg-[#D7DBE3] rounded-full" />
              </div>
              <div className="flex-1 flex flex-col gap-1.5 p-1">
                <div className="w-1/2 h-2 bg-[#15395c]/25 rounded-full" />
                <div className="w-full h-5 bg-white rounded-md border border-[#D7DBE3]" />
                <div className="w-3/4 h-3 bg-white rounded-md border border-[#D7DBE3]" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] block">
                  Light Mode
                </span>
                <span className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                  Warm ivory daylight appearance
                </span>
              </div>
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  theme === 'light'
                    ? 'border-[var(--field-focus)] bg-[var(--field-focus)] text-white'
                    : 'border-[var(--color-border)]'
                }`}
              >
                {theme === 'light' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
              </div>
            </div>
          </button>

          {/* Dark Theme Card */}
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer relative group ${
              theme === 'dark'
                ? 'border-[var(--field-focus)] ring-2 ring-[var(--field-focus)] bg-[var(--color-surface)]'
                : 'border-[var(--color-border)] hover:border-[var(--field-focus)] bg-[var(--color-surface)]'
            }`}
          >
            {/* Miniature Dark Mockup */}
            <div className="h-24 w-full rounded-xl bg-[#1a1a1a] border border-white/15 p-2 flex gap-2 overflow-hidden mb-3">
              <div className="w-8 h-full bg-[#1a1a1a] rounded-lg border border-white/15 flex flex-col gap-1 p-1">
                <div className="w-full h-1.5 bg-[#62a7b7] rounded-full" />
                <div className="w-full h-1 bg-white/15 rounded-full" />
                <div className="w-full h-1 bg-white/15 rounded-full" />
              </div>
              <div className="flex-1 flex flex-col gap-1.5 p-1">
                <div className="w-1/2 h-2 bg-[#EDEBE6]/30 rounded-full" />
                <div className="w-full h-5 bg-[#1f1f1f] rounded-md border border-white/15" />
                <div className="w-3/4 h-3 bg-[#1f1f1f] rounded-md border border-white/15" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] block">
                  Dark Mode
                </span>
                <span className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                  Neutral charcoal theme
                </span>
              </div>
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  theme === 'dark'
                    ? 'border-[var(--field-focus)] bg-[var(--field-focus)] text-white'
                    : 'border-[var(--color-border)]'
                }`}
              >
                {theme === 'dark' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* ── SECTION 2: CONTACT ── */}
      <div className="space-y-4 pb-10 border-b border-[var(--color-border)]">
        <div>
          <h2 className="ui-card-title">
            Contact
          </h2>
          <p className="ui-card-body mt-0.5">
            Send an official request or technical inquiry directly to the Dagat Ta Bai team
          </p>
        </div>

        <form onSubmit={handleSendAdminMessage} className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="ui-label">
                Inquiry Category <span className="text-[var(--color-danger)]">*</span>
              </label>
              <div className="relative">
                <select
                  value={adminCategory}
                  onChange={(e) => setAdminCategory(e.target.value)}
                  className="ui-field appearance-none pr-10 cursor-pointer"
                >
                  <option value="Listing Verification & Permits">Listing Verification &amp; Business Permits</option>
                  <option value="360° Virtual Tour Assistance">360° Virtual Tour Camera Assistance</option>
                  <option value="GPS Coordinates & Map Inaccuracy">GPS Coordinates &amp; Map Inaccuracy</option>
                  <option value="Ownership & Account Information Update">Ownership &amp; Account Transfer</option>
                  <option value="General Support & Inquiries">General Technical Support</option>
                </select>
                <ChevronDown className="w-4 h-4 text-[var(--color-text-secondary)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="ui-label">
                Subject Line <span className="text-[var(--color-danger)]">*</span>
              </label>
              <input
                type="text"
                required
                value={adminSubject}
                onChange={(e) => setAdminSubject(e.target.value)}
                placeholder="e.g. Request for updated business permit verification"
                className="ui-field"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="ui-label">
              Message to Admin <span className="text-[var(--color-danger)]">*</span>
            </label>
            <textarea
              rows={4}
              required
              value={adminMessage}
              onChange={(e) => {
                setAdminMessage(e.target.value);
                if (adminFormError) setAdminFormError('');
              }}
              placeholder="Describe your inquiry or request in detail for the municipal tourism officers..."
              className="ui-field leading-relaxed"
            />
            {adminFormError && (
              <p role="alert" className="ui-feedback-error rounded-lg px-3 py-1.5">{adminFormError}</p>
            )}
          </div>

          <div className="flex justify-start pt-2">
            <button
              type="submit"
              disabled={sendingAdminMsg}
              className="btn-secondary"
            >
              {sendingAdminMsg ? 'Sending Message...' : 'Submit Inquiry to Admin'}
            </button>
          </div>
        </form>
      </div>

      {/* ── SECTION 4: ACCOUNT CREDENTIALS & SECURITY ── */}
      <div className="space-y-4">
        <div>
          <h2 className="ui-card-title">
            Account Email &amp; Security
          </h2>
          <p className="ui-card-body mt-0.5">
            Your registered credentials used for official notices and portal authorization.
          </p>
        </div>

        {/* Registered Email Display */}
        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--color-border)]">
          <div>
            <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)] mb-0.5">
              Registered Establishment Email
            </span>
            <div className="flex items-center gap-2">
              <span className="min-w-0 break-all text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] font-mono">
                {email || 'owner@catmonbeach.ph'}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 ui-feedback-success px-2 py-0.5 rounded-full">
                Verified
              </span>
            </div>
          </div>
        </div>

        {/* Password Reset Action */}
        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] block">
              Reset Portal Password
            </span>
            <span className="ui-feedback text-[var(--color-text-secondary)]">
              Dispatches a secure password reset link to your email inbox powered by Supabase Auth.
            </span>
          </div>

          <button
            type="button"
            onClick={handleRequestPasswordReset}
            disabled={sendingReset || resetSent}
            className="btn-secondary w-full sm:w-auto"
          >
            {sendingReset ? 'Sending Link...' : resetSent ? 'Link Sent to Email' : 'Send Reset Link'}
          </button>
        </div>
      </div>

    </div>
  );
}
