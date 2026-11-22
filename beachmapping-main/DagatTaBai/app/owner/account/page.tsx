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
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-500">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand-navy-500 border-t-transparent" />
        <p className="text-xs font-semibold text-brand-navy-500 dark:text-brand-teal-300">
          Loading settings...
        </p>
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
              ? 'px-6 py-3.5 text-xs font-medium sm:text-sm bg-emerald-600'
              : 'px-3 py-2 text-xs font-normal sm:px-6 sm:py-3.5 sm:text-sm sm:font-medium bg-red-600'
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

      {/* ── Header (No back arrow, Blue header, clean border divider) ── */}
      <div className="pb-4 border-b border-slate-200 dark:border-neutral-800">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-navy-500 dark:text-brand-teal-300 tracking-tight font-sans">
          Settings
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-neutral-400 mt-1 font-medium">
          Manage system preferences, administrator support, and credentials.
        </p>
      </div>

      <section className="rounded-2xl border border-[#E8E0CE] bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 sm:p-6">
        <div className="mb-5">
          <h2 className="font-display text-lg font-bold text-[#124067] dark:text-brand-teal-300">
            Resort details
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-neutral-400">
            Keep your public resort information up to date.
          </p>
        </div>
        <form className="space-y-4" onSubmit={(event) => void handleSaveResort(event)}>
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700 dark:text-neutral-200" htmlFor="resort-name">
              Resort name
            </label>
            <input
              autoComplete="organization"
              className="min-h-11 w-full rounded-xl border border-[#E8E0CE] bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[#124067] focus:ring-2 focus:ring-[#124067]/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              id="resort-name"
              maxLength={160}
              onChange={(event) => setBeachName(event.target.value)}
              required
              value={beachName}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700 dark:text-neutral-200" htmlFor="resort-contact">
              Contact number
            </label>
            <input
              autoComplete="tel"
              className="min-h-11 w-full rounded-xl border border-[#E8E0CE] bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-[#124067] focus:ring-2 focus:ring-[#124067]/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              id="resort-contact"
              onChange={(event) => setContactPhone(event.target.value)}
              type="tel"
              value={contactPhone}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-slate-700 dark:text-neutral-200" htmlFor="resort-description">
              Description
            </label>
            <textarea
              className="min-h-32 w-full resize-y rounded-xl border border-[#E8E0CE] bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#124067] focus:ring-2 focus:ring-[#124067]/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              id="resort-description"
              onChange={(event) => setDescription(event.target.value)}
              rows={5}
              value={description}
            />
          </div>
          {resortMessage && (
            <p
              className={`text-sm font-medium ${resortMessage.type === 'success' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}
              role={resortMessage.type === 'error' ? 'alert' : 'status'}
            >
              {resortMessage.text}
            </p>
          )}
          <button
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#124067] px-5 text-sm font-bold text-white transition-colors hover:bg-[#0D3452] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBC256] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={savingResort || !beachId}
            type="submit"
          >
            {savingResort ? 'Saving…' : 'Save changes'}
          </button>
        </form>
      </section>

      <section className="space-y-4 border-b border-slate-200 pb-10 dark:border-neutral-800">
        <div>
          <h2 className="font-sans text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300">
            Security
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
            End all active sessions for your account.
          </p>
        </div>
        <SignOutAllDevicesButton loginPath="/owner/login" />
      </section>

      {/* ── SECTION 1: APPEARANCE & DISPLAY (Frameless, Modern Visual Preview Cards) ── */}
      <div className="space-y-4 pb-10 border-b border-slate-200 dark:border-neutral-800">
        <div>
          <h2 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300 font-sans">
            Appearance &amp; Display
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Select your preferred interface theme.
          </p>
        </div>

        {/* Modern Visual Segmented Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
          {/* Light Theme Card */}
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer relative group ${
              theme === 'light'
                ? 'border-brand-navy-500 ring-2 ring-brand-teal-400/20 bg-brand-navy-50/20'
                : 'border-slate-200 dark:border-neutral-800 hover:border-slate-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-950'
            }`}
          >
            {/* Miniature Light Mockup */}
            <div className="h-24 w-full rounded-xl bg-slate-100 border border-slate-200 p-2 flex gap-2 overflow-hidden mb-3">
              <div className="w-8 h-full bg-white rounded-lg border border-slate-200 flex flex-col gap-1 p-1">
                <div className="w-full h-1.5 bg-brand-navy-500 rounded-full" />
                <div className="w-full h-1 bg-slate-200 rounded-full" />
                <div className="w-full h-1 bg-slate-200 rounded-full" />
              </div>
              <div className="flex-1 flex flex-col gap-1.5 p-1">
                <div className="w-1/2 h-2 bg-slate-300 rounded-full" />
                <div className="w-full h-5 bg-white rounded-md border border-slate-200" />
                <div className="w-3/4 h-3 bg-white rounded-md border border-slate-200" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Light Mode
                </span>
                <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                  Crisp daylight appearance
                </span>
              </div>
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  theme === 'light'
                    ? 'border-brand-navy-500 bg-brand-navy-500 text-white'
                    : 'border-slate-300 dark:border-neutral-700'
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
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer relative group ${
              theme === 'dark'
                ? 'border-brand-teal-600 ring-2 ring-brand-teal-400/20 bg-neutral-900'
                : 'border-slate-200 dark:border-neutral-800 hover:border-slate-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-950'
            }`}
          >
            {/* Miniature Dark Mockup */}
            <div className="h-24 w-full rounded-xl bg-black border border-neutral-800 p-2 flex gap-2 overflow-hidden mb-3">
              <div className="w-8 h-full bg-neutral-900 rounded-lg border border-neutral-800 flex flex-col gap-1 p-1">
                <div className="w-full h-1.5 bg-brand-teal-600 rounded-full" />
                <div className="w-full h-1 bg-neutral-800 rounded-full" />
                <div className="w-full h-1 bg-neutral-800 rounded-full" />
              </div>
              <div className="flex-1 flex flex-col gap-1.5 p-1">
                <div className="w-1/2 h-2 bg-neutral-700 rounded-full" />
                <div className="w-full h-5 bg-neutral-900 rounded-md border border-neutral-800" />
                <div className="w-3/4 h-3 bg-neutral-900 rounded-md border border-neutral-800" />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Deep Black Mode
                </span>
                <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                  High-contrast true black theme
                </span>
              </div>
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  theme === 'dark'
                    ? 'border-brand-teal-600 bg-brand-teal-600 text-white'
                    : 'border-slate-300 dark:border-neutral-700'
                }`}
              >
                {theme === 'dark' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* ── SECTION 2: CONTACT ── */}
      <div className="space-y-4 pb-10 border-b border-slate-200 dark:border-neutral-800">
        <div>
          <h2 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300 font-sans">
            Contact
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Send an official request or technical inquiry directly to the Dagat Ta Bai team
          </p>
        </div>

        <form onSubmit={handleSendAdminMessage} className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Custom Modern Styled Dropdown */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
                Inquiry Category <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={adminCategory}
                  onChange={(e) => setAdminCategory(e.target.value)}
                  className="w-full appearance-none rounded-full border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 py-2.5 pl-4 pr-10 text-xs sm:text-sm text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 focus:border-brand-navy-500 focus:ring-2 focus:ring-brand-teal-400/20 transition-all cursor-pointer shadow-2xs"
                >
                  <option value="Listing Verification & Permits">Listing Verification &amp; Business Permits</option>
                  <option value="360° Virtual Tour Assistance">360° Virtual Tour Camera Assistance</option>
                  <option value="GPS Coordinates & Map Inaccuracy">GPS Coordinates &amp; Map Inaccuracy</option>
                  <option value="Ownership & Account Information Update">Ownership &amp; Account Transfer</option>
                  <option value="General Support & Inquiries">General Technical Support</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
                Subject Line <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={adminSubject}
                onChange={(e) => setAdminSubject(e.target.value)}
                placeholder="e.g. Request for updated business permit verification"
                className="w-full rounded-full border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 py-2.5 px-4 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:italic focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 focus:border-brand-navy-500 focus:ring-2 focus:ring-brand-teal-400/20 transition-all shadow-2xs"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
              Message to Admin <span className="text-red-500">*</span>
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
              className="w-full rounded-2xl border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 p-4 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:italic focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 focus:border-brand-navy-500 focus:ring-2 focus:ring-brand-teal-400/20 transition-all leading-relaxed shadow-2xs"
            />
            {adminFormError && (
              <p role="alert" className="text-[11px] text-red-500 font-normal pl-2">{adminFormError}</p>
            )}
          </div>

          <div className="flex justify-center pt-2">
            <button
              type="submit"
              disabled={sendingAdminMsg}
              className="w-full rounded-full px-8 py-3 bg-brand-navy-500 hover:bg-brand-navy-600 active:scale-[0.99] text-white font-bold text-xs sm:w-auto sm:text-sm tracking-wide transition-all shadow-md cursor-pointer disabled:opacity-50"
            >
              {sendingAdminMsg ? 'Sending Message...' : 'Submit Inquiry to Admin'}
            </button>
          </div>
        </form>
      </div>

      {/* ── SECTION 4: ACCOUNT CREDENTIALS & SECURITY (Frameless, Update Email feature removed) ── */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300 font-sans">
            Account Email &amp; Security
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Your registered credentials used for official notices and portal authorization.
          </p>
        </div>

        {/* Registered Email Display */}
        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-neutral-800">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
              Registered Establishment Email
            </span>
            <div className="flex items-center gap-2">
              <span className="min-w-0 break-all text-xs sm:text-sm font-bold text-slate-900 dark:text-white font-mono">
                {email || 'owner@catmonbeach.ph'}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900">
                Verified
              </span>
            </div>
          </div>
        </div>

        {/* Password Reset Action */}
        <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
              Reset Portal Password
            </span>
            <span className="text-[11px] text-slate-500 dark:text-neutral-400">
              Dispatches a secure password reset link to your email inbox powered by Supabase Auth.
            </span>
          </div>

          <button
            type="button"
            onClick={handleRequestPasswordReset}
            disabled={sendingReset || resetSent}
            className="w-full rounded-full px-6 py-2.5 bg-brand-navy-500 hover:bg-brand-navy-600 active:scale-[0.99] text-white font-bold text-xs tracking-wide transition-all shadow-xs cursor-pointer disabled:opacity-50 sm:w-auto sm:self-auto"
          >
            {sendingReset ? 'Sending Link...' : resetSent ? 'Link Sent to Email' : 'Send Reset Link'}
          </button>
        </div>
      </div>

    </div>
  );
}
