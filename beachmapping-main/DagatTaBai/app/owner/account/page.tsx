'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Palette,
  Shield,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { notifyRealtimeSync, useRealtimeSync } from '@/lib/realtime-sync';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';
import { ThemeToggle } from '@/components/themetoggle';
import { OwnerModalPortal } from '@/components/owner/modal-portal';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { showToast } from '@/components/ui/feedback-toasts';

interface BeachDeletionRequestState {
  beachId: string;
  beachName: string;
  status: 'pending';
  requestedAt: string;
  scheduledFor: string | null;
  daysRemaining: number | null;
  reason: string | null;
}

const INQUIRY_MESSAGE_MAX = 2000;
const INQUIRY_MESSAGE_MIN = 15;
const DEFAULT_RESET_COOLDOWN_SECONDS = 120;

const settingsCategories = [
  {
    id: 'security',
    label: 'Account & Security',
    description: 'Manage your registered email and password.',
    icon: Lock,
  },
  {
    id: 'preferences',
    label: 'Preferences',
    description: 'Choose your preferred theme mode.',
    icon: Palette,
  },
  {
    id: 'reviews',
    label: 'My Reviews',
    description: 'View and manage guest reviews for your resort.',
    icon: Star,
  },
  {
    id: 'legal',
    label: 'Legal',
    description: 'Terms of Use and Privacy Policy.',
    icon: FileText,
  },
  {
    id: 'contact',
    label: 'Contact details',
    description: 'Contact the Dagat Ta Bai team for support.',
    icon: MessageCircle,
  },
] as const;

type SettingsCategory = (typeof settingsCategories)[number]['id'];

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
  const [activeCategory, setActiveCategory] = useState<SettingsCategory | null>(null);
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState<boolean>(true);
  const [beachId, setBeachId] = useState('');
  const [beachName, setBeachName] = useState('');
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);

  const [adminCategory, setAdminCategory] = useState('Listing Verification & Permits');
  const [adminSubject, setAdminSubject] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const [sendingAdminMsg, setSendingAdminMsg] = useState(false);
  const [inquiryFeedback, setInquiryFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [inquiryFieldError, setInquiryFieldError] = useState('');

  const [sendingReset, setSendingReset] = useState(false);
  const [resetCooldownActive, setResetCooldownActive] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const resetCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Section 4: Delete Beach (7-day deletion request)
  const [deletionRequest, setDeletionRequest] = useState<BeachDeletionRequestState | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [submittingDeletion, setSubmittingDeletion] = useState(false);
  const [cancellingDeletion, setCancellingDeletion] = useState(false);
  const [deletionFeedback, setDeletionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (resetCooldownTimerRef.current) {
        clearTimeout(resetCooldownTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    Promise.all([
      fetch('/api/auth/session', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/owner/beach', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
      supabase.auth.getUser().catch(() => ({ data: { user: null } })),
      fetch('/api/owner/beach/deletion-request', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([sessionData, beachData, authResult, deletionData]) => {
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
          setBeachId(beachData[0].id || '');
          setBeachName(beachData[0].name || '');
        }
        if (deletionData && Object.prototype.hasOwnProperty.call(deletionData, 'deletionRequest')) {
          setDeletionRequest(deletionData.deletionRequest || null);
        }
      })
      .catch((error: unknown) => {
        console.error('Settings load error:', error);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useRealtimeSync(
    () => {
      fetch('/api/owner/beach/deletion-request', { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (data && Object.prototype.hasOwnProperty.call(data, 'deletionRequest')) {
            setDeletionRequest(data.deletionRequest || null);
          }
        })
        .catch((error: unknown) => {
          console.error('Beach deletion request refresh error:', error);
        });
    },
    { enabled: !loading, debounceMs: 500 }
  );

  const handleSubmitBeachDeletionRequest = async () => {
    if (!beachId || !deleteAcknowledged || submittingDeletion) return;
    setSubmittingDeletion(true);
    setDeletionFeedback(null);
    try {
      const response = await fetch('/api/owner/beach/deletion-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beachId,
          reason: deleteReason.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not submit your beach deletion request.');
      }
      setDeletionRequest(result.deletionRequest || null);
      setDeleteModalOpen(false);
      setDeleteReason('');
      setDeleteAcknowledged(false);
      setDeletionFeedback({
        type: 'success',
        message:
          result.message ||
          'Your beach deletion request is now on process for 7 days. An administrator will process it in Manage Beaches.',
      });
      notifyRealtimeSync('beaches');
      showToast(
        result.message || 'Beach deletion request is now on process for 7 days.',
        'success'
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Could not submit your beach deletion request.';
      setDeletionFeedback({ type: 'error', message });
      showToast(message, 'error');
    } finally {
      setSubmittingDeletion(false);
    }
  };

  const handleCancelBeachDeletionRequest = async () => {
    if (cancellingDeletion) return;
    const confirmed = await confirmAction({
      title: 'Cancel beach deletion request',
      message: `Cancel the pending 7-day deletion request for "${deletionRequest?.beachName || beachName || 'your beach'}"? Your beach listing will remain active.`,
      confirmLabel: 'Keep my beach',
    });
    if (!confirmed) return;

    setCancellingDeletion(true);
    setDeletionFeedback(null);
    try {
      const url = beachId
        ? `/api/owner/beach/deletion-request?beachid=${encodeURIComponent(beachId)}`
        : '/api/owner/beach/deletion-request';
      const response = await fetch(url, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not cancel your beach deletion request.');
      }
      setDeletionRequest(null);
      setDeletionFeedback({
        type: 'success',
        message: result.message || 'Your beach deletion request has been cancelled.',
      });
      notifyRealtimeSync('beaches');
      showToast(result.message || 'Beach deletion request cancelled.', 'success');
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Could not cancel your beach deletion request.';
      setDeletionFeedback({ type: 'error', message });
      showToast(message, 'error');
    } finally {
      setCancellingDeletion(false);
    }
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
          user_name: `Beach Owner (${email || 'Owner'})`,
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

  const fullBleedShellClass = 'min-h-full bg-[var(--color-bg)] text-[var(--color-text)]';

  if (loading) {
    if (!showSkeleton) {
      return <div className={fullBleedShellClass} aria-hidden="true" />;
    }
    return (
      <div className={fullBleedShellClass}>
        <div
          className="mx-auto w-full min-w-0 max-w-2xl space-y-5 px-4 py-6 sm:px-6 lg:px-8"
          aria-busy="true"
          aria-label="Loading owner settings"
        >
          <div className="pb-5 space-y-2">
            <div className="skeleton h-9 w-40" />
            <div className="skeleton h-4 w-72 max-w-full" />
          </div>
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="ui-card space-y-3 p-5">
              <div className="skeleton h-5 w-32" />
              <div className="skeleton h-3.5 w-48 max-w-full" />
              <div className="skeleton h-[42px] w-full !rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div data-owner-dashboard className={fullBleedShellClass}>
      <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {activeCategory ? (
          <header className="flex items-center gap-3 border-b border-[var(--color-border)] pb-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              aria-label="Back to settings"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)]"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="ui-card-title">
                {settingsCategories.find(({ id }) => id === activeCategory)?.label}
              </h1>
              <p className="ui-card-body text-[var(--color-text-secondary)]">
                {settingsCategories.find(({ id }) => id === activeCategory)?.description}
              </p>
            </div>
          </header>
        ) : (
          <header>
            <h1 className="ui-page-title leading-tight">Settings</h1>
          </header>
        )}

        {!activeCategory && (
          <nav aria-label="Settings" className="space-y-3.5 pt-1 sm:space-y-4">
            {settingsCategories.map(({ id, label, description, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveCategory(id)}
                className="ui-card group flex min-h-11 w-full items-center justify-between gap-3 px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--field-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] sm:gap-4 sm:px-6 sm:py-5"
              >
                <span className="flex min-w-0 items-center gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)] transition-colors duration-200 group-hover:border-[var(--field-focus)] sm:h-12 sm:w-12">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block ui-card-title">{label}</span>
                    <span className="mt-0.5 block ui-card-body text-[var(--color-text-secondary)]">
                      {description}
                    </span>
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text-secondary)] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[var(--color-title)]" aria-hidden="true" />
              </button>
            ))}
          </nav>
        )}

        <div className="mx-auto max-w-full space-y-5 pb-12 sm:max-w-2xl">
        {activeCategory === 'preferences' && (
        <section className="ui-card space-y-4 p-5" aria-labelledby="owner-settings-preferences">
          <div>
            <h2 id="owner-settings-preferences" className="ui-card-title">Preferences</h2>
            <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">Choose your preferred theme mode.</p>
          </div>
          <ThemeToggle variant="drawer" />
        </section>
        )}

        {activeCategory === 'reviews' && (
        <section className="ui-card flex min-w-0 flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="owner-settings-reviews">
          <div className="min-w-0">
            <h2 id="owner-settings-reviews" className="ui-card-title">My Reviews</h2>
            <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">View and manage guest reviews for your resort.</p>
          </div>
          <Link href="/owner/reviews" className="btn-secondary min-h-11 w-full shrink-0 !normal-case !tracking-normal sm:w-auto">View Reviews</Link>
        </section>
        )}

        {activeCategory === 'legal' && (
        <section className="space-y-5" aria-labelledby="owner-settings-legal">
          <div className="border-b border-[var(--color-border)] pb-4">
            <h2 id="owner-settings-legal" className="ui-card-title">Legal &amp; Guidelines</h2>
            <p className="mt-0.5 ui-card-body text-[var(--color-text-secondary)]">
              Terms of Use, Privacy Policy, and community guidelines.
            </p>
          </div>
          <div className="space-y-3">
            <Link href="/terms" className="ui-card flex min-h-11 items-center justify-between p-4 transition-colors hover:border-[var(--field-focus)]">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h4 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Terms of Use</h4>
                  <p className="mt-0.5 text-[length:var(--font-label)] text-[var(--color-text-secondary)]">
                    Read our terms and conditions
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--color-text-secondary)]" aria-hidden="true" />
            </Link>
            <Link href="/privacy" className="ui-card flex min-h-11 items-center justify-between p-4 transition-colors hover:border-[var(--field-focus)]">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
                  <Shield className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h4 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Privacy Policy</h4>
                  <p className="mt-0.5 text-[length:var(--font-label)] text-[var(--color-text-secondary)]">
                    Learn how we protect your data
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--color-text-secondary)]" aria-hidden="true" />
            </Link>
          </div>
        </section>
        )}

        {/* ── CONTACT THE DAGAT TA BAI TEAM ── */}
        {activeCategory === 'contact' && (
        <section
          aria-labelledby="settings-contact-heading"
          aria-busy={sendingAdminMsg}
          className="ui-card min-w-0 space-y-4 p-5"
        >
          <div>
            <h2 id="settings-contact-heading" className="ui-card-title">Contact the Dagat Ta Bai team</h2>
            <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">
              Send a request or a technical question straight to the admins.
            </p>
          </div>

          <div className="min-w-0 space-y-3.5">
            {inquiryFeedback && (
              <div
                role={inquiryFeedback.type === 'error' ? 'alert' : 'status'}
                aria-live="polite"
                className={`flex min-w-0 items-start gap-2 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-[length:var(--font-card-body)] font-medium ${
                  inquiryFeedback.type === 'success'
                    ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
                    : 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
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
                      className="ui-label mb-1.5 font-semibold"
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
                        className="ui-field h-11 min-h-11 appearance-none pr-10 text-[length:var(--font-input)] cursor-pointer"
                      >
                        <option value="Listing Verification & Permits">Listing Verification &amp; Business Permits</option>
                        <option value="360° Virtual Tour Assistance">360° Virtual Tour Camera Assistance</option>
                        <option value="GPS Coordinates & Map Inaccuracy">GPS Coordinates &amp; Map Inaccuracy</option>
                        <option value="Ownership & Account Information Update">Ownership &amp; Account Transfer</option>
                        <option value="General Support & Inquiries">General Technical Support</option>
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="inquiry-subject"
                      className="ui-label mb-1.5 font-semibold"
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
                      className="ui-field h-11 min-h-11 text-[length:var(--font-input)]"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="inquiry-message"
                      className="ui-label font-semibold"
                    >
                      Message <span className="text-red-600" aria-hidden="true">*</span>
                    </label>
                    <span className="ui-feedback font-medium tabular-nums text-[var(--color-text-secondary)]">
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
                    className={`ui-field min-h-32 resize-y text-[length:var(--font-input)] ${
                      inquiryFieldError
                        ? '!border-[var(--color-danger)]'
                        : ''
                    }`}
                  />
                  {inquiryFieldError ? (
                    <p
                      id="inquiry-message-error"
                      role="alert"
                      className="mt-1.5 flex items-center gap-1.5 ui-feedback text-[var(--color-danger)]"
                    >
                      <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      <span>{inquiryFieldError}</span>
                    </p>
                  ) : (
                    <p
                      id="inquiry-message-helper"
                      className="mt-1.5 ui-feedback text-[var(--color-text-secondary)]"
                    >
                      The more details you share, the faster we can help.
                    </p>
                  )}
                </div>
              </fieldset>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-3.5">
                <p className="inline-flex items-center gap-1.5 ui-feedback text-[var(--color-text-secondary)]">
                  <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span>Only the admin team can read this.</span>
                </p>
                <button
                  type="submit"
                  disabled={!isInquiryValid || sendingAdminMsg}
                  className="btn-primary min-h-11 w-full !normal-case !tracking-normal sm:w-auto"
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
        )}

        {/* ── SECTION 3: ACCOUNT & SECURITY ── */}
        {activeCategory === 'security' && (
        <section
          aria-labelledby="settings-security-heading"
          className="ui-card min-w-0 space-y-4 p-5"
        >
          <div>
            <h2 id="settings-security-heading" className="ui-card-title">Account &amp; security</h2>
            <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">The credentials used for official notices and sign in.</p>
          </div>

          <div className="min-w-0 space-y-4">
            <div className="flex min-w-0 flex-col gap-3 border-b border-[var(--color-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <span className="ui-label block font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                  REGISTERED EMAIL
                </span>
                <span className="mt-0.5 block break-all text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                  {email || 'Email unavailable'}
                </span>
              </div>
              {emailVerified ? (
                <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-3 py-1 text-[length:var(--font-feedback)] font-semibold text-[var(--color-success)]">
                  <BadgeCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>Verified</span>
                </span>
              ) : (
                <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1 text-[length:var(--font-feedback)] font-semibold text-[var(--color-text-secondary)]">
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>Not verified</span>
                </span>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                    Portal password
                  </p>
                  <p className="mt-0.5 ui-card-body text-[var(--color-text-secondary)]">
                    We will email a secure reset link to your registered address.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRequestPasswordReset}
                  disabled={sendingReset || resetCooldownActive}
                  className="btn-secondary min-h-11 w-full shrink-0 !normal-case !tracking-normal disabled:cursor-not-allowed sm:w-auto"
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
                  className={`flex min-w-0 items-start gap-2 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-[length:var(--font-feedback)] font-medium ${
                    resetFeedback.type === 'success'
                      ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
                      : 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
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

            <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
              <div>
                <h3 className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                  Delete Beach
                </h3>
                <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">
                  Request removal of your beach listing. Requests are processed over 7 days, followed by a 30-day recovery period.
                </p>
              </div>

              {deletionFeedback && (
                <p
                  role={deletionFeedback.type === 'error' ? 'alert' : 'status'}
                  aria-live="polite"
                  className={`flex min-w-0 items-start gap-2 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-[length:var(--font-feedback)] font-medium ${
                    deletionFeedback.type === 'success'
                      ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
                      : 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                  }`}
                >
                  {deletionFeedback.type === 'success' ? (
                    <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  <span>{deletionFeedback.message}</span>
                </p>
              )}

              {deletionRequest ? (
                <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800/70 dark:bg-amber-950/25 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[length:var(--font-feedback)] font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      On process · {deletionRequest.daysRemaining ?? 7}{' '}
                      {(deletionRequest.daysRemaining ?? 7) === 1 ? 'day' : 'days'} left
                    </span>
                    <p className="ui-card-body font-semibold text-[var(--color-title)]">
                      Deletion requested for {deletionRequest.beachName}
                    </p>
                    <p className="ui-card-body break-words text-[var(--color-text-secondary)]">
                      Submitted on{' '}
                      {new Date(deletionRequest.requestedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                      {deletionRequest.scheduledFor
                        ? ` · Scheduled for ${new Date(deletionRequest.scheduledFor).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                        : ''}
                      . You can cancel anytime during the 7-day window.
                    </p>
                    {deletionRequest.reason && (
                      <p className="ui-card-body break-words text-[var(--color-text-secondary)]">
                        Reason: {deletionRequest.reason}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={cancellingDeletion}
                    onClick={() => void handleCancelBeachDeletionRequest()}
                    className="btn-secondary min-h-11 w-full shrink-0 !normal-case !tracking-normal disabled:opacity-50 sm:w-auto"
                  >
                    {cancellingDeletion && (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    )}
                    <span>Cancel Deletion Request</span>
                  </button>
                </div>
              ) : (
                <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="min-w-0 ui-card-body text-[var(--color-text-secondary)]">
                    Your beach will be processed over 7 days, then stored in a 30-day recovery archive before permanent removal.
                  </p>
                  <button
                    type="button"
                    disabled={!beachId}
                    onClick={() => {
                      setDeleteReason('');
                      setDeleteAcknowledged(false);
                      setDeletionFeedback(null);
                      setDeleteModalOpen(true);
                    }}
                    className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--color-danger-border)] px-4 py-2 text-[length:var(--font-button)] font-semibold text-[var(--color-danger)] transition-colors hover:bg-[var(--color-danger-bg)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4" />
                    <span>Delete Beach</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
        )}
        </div>
      </div>

      {deleteModalOpen && (
        <OwnerModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !submittingDeletion) {
                setDeleteModalOpen(false);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="owner-delete-beach-modal-title"
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3
                      id="owner-delete-beach-modal-title"
                      className="text-base font-bold text-slate-900 dark:text-white"
                    >
                      Request deletion for {beachName || 'your beach'}?
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
                      7-day processing period · 30-day admin recovery archive
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submittingDeletion}
                  onClick={() => setDeleteModalOpen(false)}
                  aria-label="Close modal"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-neutral-400 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <p>
                  • Your deletion request will be sent to <strong>Admin Manage Beaches</strong> and processed over <strong>7 days</strong>.
                </p>
                <p>
                  • You will receive a notification confirming it is <strong>on process</strong>, and you can cancel anytime within 7 days.
                </p>
                <p>
                  • Once deleted, your beach listing and owner access are kept in the <strong>30-day recovery archive</strong> before permanent removal.
                </p>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="owner-beach-delete-reason"
                    className="text-xs font-semibold text-slate-700 dark:text-neutral-200"
                  >
                    Reason (optional)
                  </label>
                  <span className="text-[11px] tabular-nums text-slate-500 dark:text-neutral-400">
                    {deleteReason.length} / 300
                  </span>
                </div>
                <textarea
                  id="owner-beach-delete-reason"
                  rows={3}
                  maxLength={300}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Tell the admin why you are requesting beach deletion..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-teal-400 focus:outline-none focus:ring-2 focus:ring-brand-teal-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
              </div>

              <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={deleteAcknowledged}
                  onChange={(e) => setDeleteAcknowledged(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <span>
                  I understand my beach deletion request will be processed over 7 days and then stored in the 30-day recovery archive before permanent removal.
                </span>
              </label>

              <div className="mt-5 flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submittingDeletion}
                  onClick={() => setDeleteModalOpen(false)}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!deleteAcknowledged || submittingDeletion}
                  onClick={() => void handleSubmitBeachDeletionRequest()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  {submittingDeletion && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>Submit Deletion Request</span>
                </button>
              </div>
            </div>
          </div>
        </OwnerModalPortal>
      )}
    </div>
  );
}
