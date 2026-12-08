'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Loader2,
  Send,
} from 'lucide-react';
import { useTheme } from '@/components/themeprovider';
import { createClient } from '@/lib/supabase/client';
import { showToast } from '@/components/ui/feedback-toasts';

export default function AdminSettingsPage() {
  const { theme, setTheme } = useTheme();

  const [adminEmail, setAdminEmail] = useState('official.dagattabai@gmail.com');
  const [sendingReset, setSendingReset] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    const loadSession = async () => {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.email) {
          setAdminEmail(session.user.email);
        }
      } catch (err) {
        console.warn('Failed to load session:', err);
      }
    };

    void loadSession();
  }, []);

  const handleRequestPasswordReset = async () => {
    if (!adminEmail) {
      showToast('Admin email not detected.', 'error');
      return;
    }

    setSendingReset(true);
    try {
      const supabase = createClient();
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(adminEmail, {
        redirectTo: `${siteUrl}/reset-password`,
      });

      if (error) {
        throw new Error(error.message);
      }

      setResetSent(true);
      showToast(`Reset link sent to ${adminEmail}.`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send password reset link.';
      showToast(msg, 'error');
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
          Settings
        </h1>
      </div>

      {/* Appearance & Security */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card 1: Appearance */}
        <section className="ui-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="ui-card-title">
              Appearance
            </h2>
            <p className="ui-card-body mt-0.5">
              Interface theme
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Light Mode */}
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`min-h-11 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                theme === 'light'
                  ? 'border-[var(--field-focus)] ring-2 ring-brand-teal-600/20 bg-[var(--color-bg)]'
                  : 'border-[var(--color-border)] hover:border-[var(--field-focus)] bg-[var(--color-surface)]'
              }`}
            >
              <div className="h-16 w-full rounded-lg bg-[#FAFAF8] border border-slate-200 p-2 flex gap-1.5 overflow-hidden mb-2.5">
                <div className="w-6 h-full bg-white rounded border border-slate-200 flex flex-col gap-1 p-1">
                  <div className="w-full h-1 bg-[#144679] rounded-full" />
                  <div className="w-full h-1 bg-slate-200 rounded-full" />
                </div>
                <div className="flex-1 flex flex-col gap-1 p-0.5">
                  <div className="w-1/2 h-1.5 bg-slate-300 rounded-full" />
                  <div className="w-full h-4 bg-white rounded border border-slate-200" />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="ui-label">
                  Light
                </span>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    theme === 'light'
                      ? 'border-[var(--field-focus)] bg-[var(--field-focus)]'
                      : 'border-[var(--color-border)]'
                  }`}
                >
                  {theme === 'light' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </div>
            </button>

            {/* Dark Mode */}
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`min-h-11 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'border-[var(--field-focus)] ring-2 ring-brand-teal-400/25 bg-[var(--color-bg)]'
                  : 'border-[var(--color-border)] hover:border-[var(--field-focus)] bg-[var(--color-surface)]'
              }`}
            >
              <div className="h-16 w-full rounded-lg bg-[#1a1a1a] border border-neutral-800 p-2 flex gap-1.5 overflow-hidden mb-2.5">
                <div className="w-6 h-full bg-[#1f1f1f] rounded border border-neutral-800 flex flex-col gap-1 p-1">
                  <div className="w-full h-1 bg-[#62a7b7] rounded-full" />
                  <div className="w-full h-1 bg-neutral-700 rounded-full" />
                </div>
                <div className="flex-1 flex flex-col gap-1 p-0.5">
                  <div className="w-1/2 h-1.5 bg-neutral-700 rounded-full" />
                  <div className="w-full h-4 bg-[#1f1f1f] rounded border border-neutral-800" />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="ui-label">
                  Dark
                </span>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    theme === 'dark'
                      ? 'border-[var(--field-focus)] bg-[var(--field-focus)]'
                      : 'border-[var(--color-border)]'
                  }`}
                >
                  {theme === 'dark' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* Card 2: Security & Password Reset */}
        <section className="ui-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="ui-card-title">
              Security
            </h2>
            <p className="ui-card-body mt-0.5">
              Admin account email and password reset
            </p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--color-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="email"
                value={adminEmail}
                readOnly
                disabled
                aria-label="Administrator email"
                className="ui-field !pl-10 !pr-24 opacity-80 cursor-not-allowed"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--color-success-bg)] text-[var(--color-success)] border border-[var(--color-success-border)] text-xs font-medium">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                <span>Verified</span>
              </span>
            </div>

            <button
              type="button"
              onClick={handleRequestPasswordReset}
              disabled={sendingReset || resetSent}
              className="btn-primary w-full sm:w-auto gap-2 disabled:opacity-50"
            >
              {sendingReset ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : resetSent ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Reset Link Sent</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Send Password Reset Link</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
