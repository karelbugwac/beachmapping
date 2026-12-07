'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Lock,
  Mail,
  Send,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { notifyRealtimeSync } from '@/lib/realtime-sync';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';
import { FormCardFooter } from '@/components/owner/FormCardFooter';

const INQUIRY_MESSAGE_MAX = 2000;
const INQUIRY_MESSAGE_MIN = 15;
const DEFAULT_RESET_COOLDOWN_SECONDS = 120;

function normalizePhoneDigits(raw: string | null | undefined): string {
  return (raw || '').replace(/^\+63\s*/, '').replace(/\D/g, '').slice(0, 10);
}

function sanitizePhoneInput(value: string): string {
  let cleaned = value.replace(/\D/g, '');
  if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
  return cleaned.slice(0, 10);
}

function parseRetrySecondsFromError(error: unknown): number {
  if (!error || typeof error !== 'object') return DEFAULT_RESET_COOLDOWN_SECONDS;
  const message = 'message' in error && typeof error.message === 'string' ? error.message : '';
  const match = message.match(/(\d+)\s*(?:second|sec|s)\b/i);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return DEFAULT_RESET_COOLDOWN_SECONDS;
}

function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const status = 'status' in error ? Number(error.status) : NaN;
  const message = 'message' in error && typeof error.message === 'string' ? error.message : '';
  return (
    status === 429 ||
    /rate limit|too many requests|only request this after/i.test(message)
  );
}

export default function OwnerSettingsPage() {
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState<boolean>(true);
  const [beachId, setBeachId] = useState('');
  const [beachName, setBeachName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [description, setDescription] = useState('');
  const [savingResort, setSavingResort] = useState(false);
  const [resortSaveError, setResortSaveError] = useState(false);
  const [resortFieldErrors, setResortFieldErrors] = useState<{
    name?: string;
    contactphone?: string;
  }>({});
  const resortFormRef = useRef<HTMLFormElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [resortBaseline, setResortBaseline] = useState({
    beachName: '',
    contactPhone: '',
    description: '',
  });
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);

  // Section 2: Contact Admin Form State (inline feedback only)
  const [adminCategory, setAdminCategory] = useState('Listing Verification & Permits');
  const [adminSubject, setAdminSubject] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const [sendingAdminMsg, setSendingAdminMsg] = useState(false);
  const [inquiryFeedback, setInquiryFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [inquiryFieldError, setInquiryFieldError] = useState('');

  // Section 3: Account & Security (inline feedback only)
  const [sendingReset, setSendingReset] = useState(false);
  const [resetCooldownActive, setResetCooldownActive] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const resetCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetCooldownTimerRef.current) {
        clearTimeout(resetCooldownTimerRef.current);
      }
    };
  }, []);

  const adjustDescriptionHeight = () => {
    const el = descriptionRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  };

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      fetch('/api/auth/session', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/owner/beach', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
      supabase.auth.getUser().catch(() => ({ data: { user: null } })),
    ])
      .then(([sessionData, beachData, authResult]) => {
        const authUser = authResult?.data?.user as
          | { email?: string | null; email_confirmed_at?: string | null; confirmed_at?: string | null }
          | null;
        if (sessionData.user?.email) {
          setEmail(sessionData.user.email);
        } else if (authUser?.email) {
          setEmail(authUser.email);
        }
        if (authUser) {
          setEmailVerified(Boolean(authUser.email_confirmed_at || authUser.confirmed_at));
        }
        if (Array.isArray(beachData) && beachData.length > 0) {
          const cleanPhone = normalizePhoneDigits(beachData[0].contactphone);
          setBeachId(beachData[0].id || '');
          setBeachName(beachData[0].name || '');
          setContactPhone(cleanPhone);
          setDescription(beachData[0].description || '');
          setResortBaseline({
            beachName: beachData[0].name || '',
            contactPhone: cleanPhone,
            description: beachData[0].description || '',
          });
        }
      })
      .catch((error: unknown) => {
        console.error('Settings load error:', error);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!loading) {
      adjustDescriptionHeight();
    }
  }, [loading, description]);

  const resortChangedFieldCount = [
    beachName !== resortBaseline.beachName,
    contactPhone !== resortBaseline.contactPhone,
    description !== resortBaseline.description,
  ].filter(Boolean).length;
  const resortDirty = resortChangedFieldCount > 0;
  const resortValidationErrorCount = Object.keys(resortFieldErrors).length;

  useEffect(() => {
    if (!resortDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [resortDirty]);

  const validateResortForm = () => {
    const nextErrors: { name?: string; contactphone?: string } = {};
    if (!beachName.trim()) {
      nextErrors.name = 'Resort establishment name is required.';
    }
    if (contactPhone && !/^\d{10}$/.test(contactPhone)) {
      nextErrors.contactphone = 'Enter 10 digits, for example 9123456789.';
    }
    setResortFieldErrors(nextErrors);
    return nextErrors;
  };

  const handleSaveResort = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!beachId) {
      setResortSaveError(true);
      return;
    }

    const validationErrors = validateResortForm();
    if (Object.keys(validationErrors).length > 0) {
      window.requestAnimationFrame(() => {
        const firstId = validationErrors.name ? 'resort-name' : 'resort-contact';
        document.getElementById(firstId)?.focus();
      });
      return;
    }

    setSavingResort(true);
    setResortSaveError(false);
    setResortFieldErrors({});
    try {
      const response = await fetch('/api/owner/beach', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: beachId,
          name: beachName,
          contactphone: contactPhone ? `+63 ${contactPhone}` : '',
          description,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save resort details.');
      }
      const savedPhone = normalizePhoneDigits(result.beach.contactphone);
      setBeachName(result.beach.name || '');
      setContactPhone(savedPhone);
      setDescription(result.beach.description || '');
      setResortBaseline({
        beachName: result.beach.name || '',
        contactPhone: savedPhone,
        description: result.beach.description || '',
      });
      notifyRealtimeSync('beaches');
    } catch (error: unknown) {
      console.error('Resort settings save error:', error);
      setResortSaveError(true);
    } finally {
      setSavingResort(false);
    }
  };

  const discardResortChanges = () => {
    const baseline = resortBaseline;
    setBeachName(baseline.beachName);
    setContactPhone(baseline.contactPhone);
    setDescription(baseline.description);
    setResortSaveError(false);
    setResortFieldErrors({});
  };

  // Password Reset Link Request (Powered by Supabase Auth, inline feedback only)
  const handleRequestPasswordReset = async () => {
    if (!email) {
      setResetFeedback({
        type: 'error',
        message: "Couldn't send the reset link. Please try again.",
      });
      return;
    }

    setSendingReset(true);
    setResetFeedback(null);
    try {
      const supabase = createClient();
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${siteUrl}/reset-password`,
      });

      if (error) {
        if (isRateLimitError(error)) {
          const retrySeconds = parseRetrySecondsFromError(error);
          setResetCooldownActive(true);
          if (resetCooldownTimerRef.current) {
            clearTimeout(resetCooldownTimerRef.current);
          }
          resetCooldownTimerRef.current = setTimeout(() => {
            setResetCooldownActive(false);
          }, retrySeconds * 1000);
          setResetFeedback({
            type: 'error',
            message: 'Please wait a few minutes before requesting another link.',
          });
          return;
        }
        setResetFeedback({
          type: 'error',
          message: "Couldn't send the reset link. Please try again.",
        });
        return;
      }

      setResetFeedback({
        type: 'success',
        message: `Reset link sent to ${email}. Check your inbox and spam folder.`,
      });
    } catch {
      setResetFeedback({
        type: 'error',
        message: "Couldn't send the reset link. Please try again.",
      });
    } finally {
      setSendingReset(false);
    }
  };

  const formattedComment = `[Owner Support Inquiry - ${adminCategory}] Subject: ${adminSubject.trim()} | Details: ${adminMessage.trim()}`;
  const isInquiryValid =
    Boolean(adminCategory.trim()) &&
    Boolean(adminSubject.trim()) &&
    adminMessage.trim().length >= INQUIRY_MESSAGE_MIN &&
    formattedComment.length <= INQUIRY_MESSAGE_MAX;

  // Contact Admin Submission (existing endpoint & validation, inline feedback only)
  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSubject.trim() || !adminMessage.trim()) {
      setInquiryFieldError('Please enter both subject and message details.');
      return;
    }

    if (adminMessage.trim().length < INQUIRY_MESSAGE_MIN) {
      setInquiryFieldError(`Message must be at least ${INQUIRY_MESSAGE_MIN} characters long.`);
      return;
    }

    if (formattedComment.length > INQUIRY_MESSAGE_MAX) {
      setInquiryFieldError(`Message must stay within ${INQUIRY_MESSAGE_MAX} characters including the subject.`);
      return;
    }

    setSendingAdminMsg(true);
    setInquiryFieldError('');
    setInquiryFeedback(null);

    try {
      const response = await fetch('/api/platform-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_name: `Beach Owner (${email || beachName})`,
          rating: 5,
          comment: formattedComment,
        }),
      });

      if (!response.ok) {
        setInquiryFeedback({
          type: 'error',
          message: "Couldn't send your inquiry. Please try again.",
        });
        return;
      }

      setInquiryFeedback({
        type: 'success',
        message: 'Inquiry sent. Thank you!',
      });
      setAdminSubject('');
      setAdminMessage('');
    } catch {
      setInquiryFeedback({
        type: 'error',
        message: "Couldn't send your inquiry. Please try again.",
      });
    } finally {
      setSendingAdminMsg(false);
    }
  };

  const fullBleedShellClass =
    'owner-settings-surface -mx-7 -my-6 sm:-m-6 lg:-m-8 min-h-[calc(100%+3rem)] lg:min-h-[calc(100%+4rem)] bg-white dark:bg-[var(--color-bg)]';

  if (loading) {
    if (!showSkeleton) {
      return <div className={fullBleedShellClass} aria-hidden="true" />;
    }
    return (
      <div className={fullBleedShellClass}>
        <div
          className="mx-auto w-full min-w-0 max-w-5xl px-4 py-6 sm:px-6 lg:px-8"
          aria-busy="true"
          aria-label="Loading owner settings"
        >
          <div className="pb-5 space-y-2">
            <div className="skeleton h-9 w-40" />
            <div className="skeleton h-4 w-72 max-w-full" />
          </div>
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-y-5 border-t border-slate-200 py-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-x-10 dark:border-neutral-800"
            >
              <div className="space-y-2">
                <div className="skeleton h-5 w-32" />
                <div className="skeleton h-3.5 w-48 max-w-full" />
              </div>
              <div className="space-y-3.5">
                <div className="skeleton h-[42px] w-full !rounded-xl" />
                <div className="skeleton h-24 w-full !rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div data-owner-dashboard className={fullBleedShellClass}>
      <div className="mx-auto w-full min-w-0 max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        {/* ── Header ── */}
        <header className="pb-5">
          <h1 className="text-3xl font-bold tracking-tight text-brand-navy-500 dark:text-white">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
            Your resort profile, support and account security.
          </p>
        </header>

        {/* ── SECTION 1: RESORT DETAILS ── */}
        <section
          aria-labelledby="settings-resort-heading"
          aria-busy={savingResort}
          className="grid grid-cols-1 gap-y-5 border-t border-slate-200 py-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-x-10 dark:border-neutral-800"
        >
          <div>
            <h2
              id="settings-resort-heading"
              className="text-base font-semibold text-brand-navy-500 dark:text-white"
            >
              Resort details
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
              Keep your public resort information up to date. You can edit everything in{' '}
              <Link
                href="/owner/beach"
                className="font-semibold text-brand-navy-500 underline underline-offset-2 hover:text-brand-navy-600 focus-visible:rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:text-brand-teal-300"
              >
                Manage information
              </Link>
              .
            </p>
          </div>

          <div className="min-w-0 space-y-3.5">
            <form
              ref={resortFormRef}
              noValidate
              onSubmit={(event) => void handleSaveResort(event)}
              className="space-y-3.5"
            >
              <fieldset disabled={savingResort} className="contents">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="resort-name"
                      className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-neutral-200"
                    >
                      Resort name
                    </label>
                    <input
                      id="resort-name"
                      type="text"
                      autoComplete="organization"
                      maxLength={160}
                      required
                      value={beachName}
                      aria-invalid={Boolean(resortFieldErrors.name)}
                      aria-describedby={resortFieldErrors.name ? 'resort-name-error' : undefined}
                      onChange={(event) => {
                        setBeachName(event.target.value);
                        setResortSaveError(false);
                        setResortFieldErrors((prev) => {
                          if (!prev.name) return prev;
                          const next = { ...prev };
                          delete next.name;
                          return next;
                        });
                      }}
                      className={`h-[42px] w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:!outline-none focus-visible:!outline-none focus:ring-2 focus:ring-brand-teal-400 focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:bg-neutral-900 dark:text-white ${
                        resortFieldErrors.name
                          ? 'border-red-600 focus:border-red-600 dark:border-red-500'
                          : 'border-slate-300 focus:border-brand-teal-400 dark:border-neutral-700 dark:focus:border-brand-teal-400'
                      }`}
                    />
                    {resortFieldErrors.name && (
                      <p
                        id="resort-name-error"
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-300"
                      >
                        <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                        <span>{resortFieldErrors.name}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="resort-contact"
                      className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-neutral-200"
                    >
                      Contact number
                    </label>
                    <div
                      className={`flex h-[42px] w-full items-center overflow-hidden rounded-xl border bg-white transition-colors focus-within:ring-2 focus-within:ring-brand-teal-400 dark:bg-neutral-900 ${
                        resortFieldErrors.contactphone
                          ? 'border-red-600 focus-within:border-red-600 dark:border-red-500'
                          : 'border-slate-300 focus-within:border-brand-teal-400 dark:border-neutral-700 dark:focus-within:border-brand-teal-400'
                      }`}
                    >
                      <span className="flex h-full items-center border-r border-slate-300 bg-slate-100 px-3.5 text-sm font-semibold text-slate-700 select-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                        +63
                      </span>
                      <input
                        id="resort-contact"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="tel-national"
                        maxLength={10}
                        placeholder="9123456789"
                        value={contactPhone}
                        aria-invalid={Boolean(resortFieldErrors.contactphone)}
                        aria-describedby={
                          resortFieldErrors.contactphone
                            ? 'resort-contact-error'
                            : 'resort-contact-helper'
                        }
                        onChange={(event) => {
                          setContactPhone(sanitizePhoneInput(event.target.value));
                          setResortSaveError(false);
                          setResortFieldErrors((prev) => {
                            if (!prev.contactphone) return prev;
                            const next = { ...prev };
                            delete next.contactphone;
                            return next;
                          });
                        }}
                        className="h-full w-full min-w-0 bg-transparent px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:!outline-none focus-visible:!outline-none dark:text-white"
                      />
                    </div>
                    {resortFieldErrors.contactphone ? (
                      <p
                        id="resort-contact-error"
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-300"
                      >
                        <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                        <span>{resortFieldErrors.contactphone}</span>
                      </p>
                    ) : (
                      <p
                        id="resort-contact-helper"
                        className="mt-1.5 text-xs text-slate-500 dark:text-neutral-400"
                      >
                        10-digit mobile number, for example 9123456789.
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="resort-description"
                    className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-neutral-200"
                  >
                    Description
                  </label>
                  <textarea
                    ref={descriptionRef}
                    id="resort-description"
                    rows={4}
                    value={description}
                    onChange={(event) => {
                      setDescription(event.target.value);
                      setResortSaveError(false);
                      adjustDescriptionHeight();
                    }}
                    className="min-h-[104px] max-h-[320px] w-full resize-none overflow-y-auto rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:border-brand-teal-400 focus:!outline-none focus-visible:!outline-none focus:ring-2 focus:ring-brand-teal-400 focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:focus:border-brand-teal-400"
                  />
                </div>
              </fieldset>
            </form>

            <FormCardFooter
              appearance="settings"
              dirty={resortDirty}
              saving={savingResort}
              hasError={resortSaveError}
              validationErrorCount={resortValidationErrorCount}
              changedFieldCount={resortChangedFieldCount}
              onDiscard={discardResortChanges}
              onSave={() => resortFormRef.current?.requestSubmit()}
            />
          </div>
        </section>

        {/* ── SECTION 2: CONTACT THE DAGAT TA BAI TEAM ── */}
        <section
          aria-labelledby="settings-contact-heading"
          aria-busy={sendingAdminMsg}
          className="grid grid-cols-1 gap-y-5 border-t border-slate-200 py-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-x-10 dark:border-neutral-800"
        >
          <div>
            <h2
              id="settings-contact-heading"
              className="text-base font-semibold text-brand-navy-500 dark:text-white"
            >
              Contact the Dagat Ta Bai team
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
              Send a request or a technical question straight to the admins.
            </p>
          </div>

          <div className="min-w-0 space-y-3.5">
            {inquiryFeedback && (
              <div
                role={inquiryFeedback.type === 'error' ? 'alert' : 'status'}
                aria-live="polite"
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                  inquiryFeedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {inquiryFeedback.type === 'success' ? (
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                )}
                <span>{inquiryFeedback.message}</span>
              </div>
            )}

            <form noValidate onSubmit={handleSendAdminMessage} className="space-y-3.5">
              <fieldset disabled={sendingAdminMsg} className="contents">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="inquiry-category"
                      className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-neutral-200"
                    >
                      Inquiry category <span className="text-red-600" aria-hidden="true">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="inquiry-category"
                        required
                        aria-required="true"
                        value={adminCategory}
                        onChange={(e) => {
                          setAdminCategory(e.target.value);
                          if (inquiryFeedback?.type === 'success') setInquiryFeedback(null);
                        }}
                        className="h-[42px] w-full appearance-none rounded-xl border border-slate-300 bg-white px-3.5 pr-10 text-sm text-slate-900 transition-colors focus:border-brand-teal-400 focus:!outline-none focus-visible:!outline-none focus:ring-2 focus:ring-brand-teal-400 focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer"
                      >
                        <option value="Listing Verification & Permits">Listing Verification &amp; Business Permits</option>
                        <option value="360° Virtual Tour Assistance">360° Virtual Tour Camera Assistance</option>
                        <option value="GPS Coordinates & Map Inaccuracy">GPS Coordinates &amp; Map Inaccuracy</option>
                        <option value="Ownership & Account Information Update">Ownership &amp; Account Transfer</option>
                        <option value="General Support & Inquiries">General Technical Support</option>
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="inquiry-subject"
                      className="mb-1.5 block text-[13px] font-semibold text-slate-700 dark:text-neutral-200"
                    >
                      Subject <span className="text-red-600" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="inquiry-subject"
                      type="text"
                      required
                      aria-required="true"
                      value={adminSubject}
                      onChange={(e) => {
                        setAdminSubject(e.target.value);
                        if (inquiryFieldError) setInquiryFieldError('');
                        if (inquiryFeedback) setInquiryFeedback(null);
                      }}
                      placeholder="e.g. Request for updated business permit verification"
                      className="h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-brand-teal-400 focus:!outline-none focus-visible:!outline-none focus:ring-2 focus:ring-brand-teal-400 focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="inquiry-message"
                      className="block text-[13px] font-semibold text-slate-700 dark:text-neutral-200"
                    >
                      Message <span className="text-red-600" aria-hidden="true">*</span>
                    </label>
                    <span className="text-xs font-medium tabular-nums text-slate-500 dark:text-neutral-400">
                      {adminMessage.length} / {INQUIRY_MESSAGE_MAX}
                    </span>
                  </div>
                  <textarea
                    id="inquiry-message"
                    rows={4}
                    required
                    aria-required="true"
                    maxLength={INQUIRY_MESSAGE_MAX}
                    aria-invalid={Boolean(inquiryFieldError)}
                    aria-describedby={inquiryFieldError ? 'inquiry-message-error' : 'inquiry-message-helper'}
                    value={adminMessage}
                    onChange={(e) => {
                      setAdminMessage(e.target.value);
                      if (inquiryFieldError) setInquiryFieldError('');
                      if (inquiryFeedback) setInquiryFeedback(null);
                    }}
                    placeholder="Describe your inquiry or request in detail for the municipal tourism officers..."
                    className={`min-h-[120px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 transition-colors focus:!outline-none focus-visible:!outline-none focus:ring-2 focus:ring-brand-teal-400 focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:bg-neutral-900 dark:text-white ${
                      inquiryFieldError
                        ? 'border-red-600 focus:border-red-600 dark:border-red-500'
                        : 'border-slate-300 focus:border-brand-teal-400 dark:border-neutral-700 dark:focus:border-brand-teal-400'
                    }`}
                  />
                  {inquiryFieldError ? (
                    <p
                      id="inquiry-message-error"
                      role="alert"
                      className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-300"
                    >
                      <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      <span>{inquiryFieldError}</span>
                    </p>
                  ) : (
                    <p
                      id="inquiry-message-helper"
                      className="mt-1.5 text-xs text-slate-500 dark:text-neutral-400"
                    >
                      The more details you share, the faster we can help.
                    </p>
                  )}
                </div>
              </fieldset>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 dark:border-neutral-800">
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-neutral-400">
                  <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>Only the admin team can read this.</span>
                </p>
                <button
                  type="submit"
                  disabled={!isInquiryValid || sendingAdminMsg}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-navy-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto cursor-pointer"
                >
                  {sendingAdminMsg ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Send aria-hidden="true" className="h-4 w-4" />
                  )}
                  <span>{sendingAdminMsg ? 'Sending...' : 'Send inquiry'}</span>
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* ── SECTION 3: ACCOUNT & SECURITY ── */}
        <section
          aria-labelledby="settings-security-heading"
          className="grid grid-cols-1 gap-y-5 border-t border-slate-200 py-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-x-10 dark:border-neutral-800"
        >
          <div>
            <h2
              id="settings-security-heading"
              className="text-base font-semibold text-brand-navy-500 dark:text-white"
            >
              Account &amp; security
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
              The credentials used for official notices and sign in.
            </p>
          </div>

          <div className="min-w-0 space-y-3.5">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800">
              <div className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-neutral-400">
                  REGISTERED EMAIL
                </span>
                <span className="mt-0.5 block break-all text-[15px] font-semibold text-brand-navy-500 dark:text-white">
                  {email || 'owner@catmonbeach.ph'}
                </span>
              </div>
              {emailVerified ? (
                <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <BadgeCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>Verified</span>
                </span>
              ) : (
                <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-brand-sun-100 px-3 py-1 text-xs font-semibold text-amber-900 dark:bg-brand-navy-800 dark:text-brand-sun-200">
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>Not verified</span>
                </span>
              )}
            </div>

            <div className="space-y-3 border-b border-slate-100 pb-3.5 dark:border-neutral-800">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-brand-navy-500 dark:text-white">
                    Portal password
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                    We will email a secure reset link to your registered address.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRequestPasswordReset}
                  disabled={sendingReset || resetCooldownActive}
                  className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-brand-navy-500 bg-white px-4 py-2 text-sm font-semibold text-brand-navy-500 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto dark:border-brand-teal-400 dark:bg-neutral-900 dark:text-brand-teal-300 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  {sendingReset ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Mail aria-hidden="true" className="h-4 w-4" />
                  )}
                  <span>{sendingReset ? 'Sending...' : 'Send reset link'}</span>
                </button>
              </div>

              {resetFeedback && (
                <p
                  role={resetFeedback.type === 'error' ? 'alert' : 'status'}
                  aria-live="polite"
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    resetFeedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                  }`}
                >
                  {resetFeedback.type === 'success' ? (
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  <span>{resetFeedback.message}</span>
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
