'use client';

import React, { useState, useEffect, use, useRef } from 'react';
import Link from 'next/link';
import { showToast } from '@/components/ui/feedback-toasts';
import { validateSafeText } from '@/lib/validation/safe-text';
import { notifyRealtimeSync, useRealtimeSync } from '@/lib/realtime-sync';
import { getApplicationNotesDisplay } from '@/lib/utils/application-review-notes';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';
import {
  ChevronLeft,
  Camera,
  FileText,
  AlertCircle,
  Loader2,
  Eye,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Palmtree,
  IdCard,
} from 'lucide-react';

interface ApplicationData {
  id: string;
  applicantfullname?: string;
  applicant_name?: string;
  applicantemail: string;
  businessname: string;
  beachname: string;
  contactphone?: string;
  contact_info?: string;
  businesspermitpath?: string;
  business_permit_url?: string | null;
  proofofownershippath?: string;
  proof_of_ownership_url?: string | null;
  ownership_proof_path?: string;
  valididpath?: string | null;
  valid_id_url?: string | null;
  liveselfiepath?: string;
  live_selfie_url?: string | null;
  livenessstatus?: 'passed' | 'failed' | 'flagged' | 'pending';
  livenesscheckedat?: string | null;
  livenessattempts?: number;
  livenesssnapshotpath?: string | null;
  liveness_snapshot_url?: string | null;
  livenessflaggedreasons?: string[];
  status: 'pending' | 'under_review' | 'for_approval' | 'approved' | 'rejected' | 'needs_changes';
  statusnote?: string | null;
  statusupdatedat: string;
  rejectionreason?: string;
  accountstatus?: 'active' | 'under_review' | 'suspended' | null;
  account_status_reason?: string | null;
  createdat: string;
}

export default function AdminApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);

  const [application, setApplication] = useState<ApplicationData | null>(null);
  const [status, setStatus] = useState<'pending' | 'under_review' | 'for_approval' | 'approved' | 'rejected' | 'needs_changes'>('pending');
  const [adminNotes, setAdminNotes] = useState('');
  const [notesError, setNotesError] = useState('');
  const [documentMessage, setDocumentMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [submitting, setSubmitting] = useState(false);
  const [previewDocument, setPreviewDocument] = useState<{ url: string; title: string } | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const previewDialogRef = useRef<HTMLDivElement | null>(null);
  const previewTriggerRef = useRef<HTMLElement | null>(null);

  const openDocument = (path?: string | null, label = 'Document') => {
    if (!path) {
      setDocumentMessage(`No uploaded ${label.toLowerCase()} available.`);
      return;
    }

    const normalized = path.trim();
    const isRemote = /^https?:\/\//i.test(normalized);
    const isLocalPath = /^\/?(uploads|files|storage|permits|titles|public|images)\//i.test(normalized);

    if (isRemote || isLocalPath) {
      previewTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setZoomLevel(1);
      setPreviewDocument({ url: normalized, title: label });
      setDocumentMessage(null);
      return;
    }

    setDocumentMessage(`${label} is not linked to a viewable file.`);
  };

  useEffect(() => {
    if (!previewDocument) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => {
      previewDialogRef.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPreviewDocument(null);
        requestAnimationFrame(() => previewTriggerRef.current?.focus());
        return;
      }
      if (event.key !== 'Tab') return;
      const items = previewDialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], iframe');
      if (!items?.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [previewDocument]);

  useEffect(() => {
    if (!previewDocument) previewTriggerRef.current?.focus();
  }, [previewDocument]);

  const notesDisplay = application
    ? getApplicationNotesDisplay(status, application.rejectionreason, application.statusnote)
    : null;

  const fetchDetail = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/admin/applications/${resolvedParams.id}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.application) {
        setApplication(data.application);
        setStatus(data.application.status || 'pending');
        if (!silent) {
          setAdminNotes(
            data.application.status === 'pending' ? '' : data.application.rejectionreason || ''
          );
        }
      }
    } catch (err) {
      console.error('Failed to load application detail:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDetail(false);
  }, [resolvedParams.id]);

  useRealtimeSync(() => {
    void fetchDetail(true);
  });

  const handleApprove = async () => {
    if (!application) return;
    setSubmitting(true);

    try {
      const res = await fetch(`/api/admin/applications/${resolvedParams.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          expected_status_updated_at: application.statusupdatedat,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to approve application');

      setStatus('approved');
      notifyRealtimeSync('all');
      showToast(`Approved! 6-digit PIN emailed to ${application.applicantemail}.`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!application) return;
    const reason = adminNotes.trim();
    if (!reason) {
      showToast('Add a rejection reason in Notes before rejecting.', 'error');
      return;
    }
    const validation = validateSafeText(reason, { max: 500 });
    if (!validation.ok) {
      setNotesError(validation.error);
      return;
    }
    setSubmitting(true);

    try {
      const res = await fetch(`/api/admin/applications/${resolvedParams.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          rejectionreason: validation.value,
          note: validation.value,
          expected_status_updated_at: application.statusupdatedat,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reject application');

      setStatus('rejected');
      setApplication((current) =>
        current ? { ...current, rejectionreason: reason } : current
      );
      notifyRealtimeSync('applications');
      showToast('Application rejected.', 'error');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Rejection failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartReview = async () => {
    if (!application) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/applications/${resolvedParams.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'start_review',
          expected_status_updated_at: application.statusupdatedat,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start review');
      setStatus('under_review');
      notifyRealtimeSync('applications');
      showToast('Started review.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to start review', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMoveToApproval = async () => {
    if (!application) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/applications/${resolvedParams.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'move_to_approval',
          expected_status_updated_at: application.statusupdatedat,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to move to approval');
      setStatus('for_approval');
      notifyRealtimeSync('applications');
      showToast('Moved to approval.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to move to approval', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestChanges = async () => {
    if (!application) return;
    const reason = adminNotes.trim();
    if (!reason) {
      showToast('Add a note before requesting changes.', 'error');
      return;
    }
    const validation = validateSafeText(reason, { max: 500 });
    if (!validation.ok) {
      setNotesError(validation.error);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/applications/${resolvedParams.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_changes',
          note: validation.value,
          expected_status_updated_at: application.statusupdatedat,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to request changes');
      setStatus('needs_changes');
      notifyRealtimeSync('applications');
      showToast('Changes requested.', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to request changes', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    if (!showSkeleton) {
      return <div className="min-h-[60vh]" aria-hidden="true" />;
    }
    return (
      <div className="max-w-3xl mx-auto space-y-6" aria-busy="true" aria-label="Loading application detail">
        <div className="skeleton h-6 w-36" />
        <div className="ui-card container-box space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="skeleton h-7 w-56" />
              <div className="skeleton h-4 w-44" />
            </div>
            <div className="skeleton h-7 w-24 !rounded-full" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="skeleton h-16 w-full !rounded-xl" />
            <div className="skeleton h-16 w-full !rounded-xl" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="skeleton h-32 w-full !rounded-xl" />
            <div className="skeleton h-32 w-full !rounded-xl" />
            <div className="skeleton h-32 w-full !rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!application) {
    return (
      <div className="py-16 max-w-md mx-auto text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-[var(--color-danger)] mx-auto" />
        <h1 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)]">Application Not Found</h1>
        <Link
          href="/admin/applications"
          className="btn-secondary gap-1.5"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        href="/admin/applications"
        className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--font-btn)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Back to Applications</span>
      </Link>

      <div className="ui-surface overflow-hidden">
        <div className="p-6 border-b border-[var(--color-border)] flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)] flex items-center justify-center flex-shrink-0">
              <Palmtree className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[length:var(--font-h2)] font-semibold leading-[1.3] text-[var(--color-title)] truncate">
                  {application.beachname}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[length:var(--font-button)] font-medium capitalize ${
                    status === 'approved'
                      ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]'
                      : status === 'rejected'
                        ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger-border)]'
                        : status === 'needs_changes'
                          ? 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-700'
                          : 'bg-[var(--color-bg)] text-[var(--color-title)] border-[var(--color-border)]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      status === 'approved'
                        ? 'bg-emerald-500'
                        : status === 'rejected'
                          ? 'bg-rose-500'
                          : status === 'needs_changes'
                            ? 'bg-amber-500'
                            : 'bg-[var(--field-focus)]'
                    }`}
                  />
                  <span>{status.replaceAll('_', ' ')}</span>
                </span>
              </div>
              <p className="ui-card-body truncate mt-0.5">
                {application.businessname}
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-[var(--color-bg)] p-4 rounded-2xl border border-[var(--color-border)]">
            <div>
              <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)] block">
                Applicant
              </span>
              <span className="ui-card-title text-sm mt-1 block">
                {application.applicantfullname || application.applicant_name || 'Not provided'}
              </span>
            </div>

            <div>
              <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)] block">
                Email
              </span>
              <span className="ui-card-title text-sm mt-1 block truncate">
                {application.applicantemail}
              </span>
            </div>

            <div>
              <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)] block">
                Account status
              </span>
              <span className="ui-card-title text-sm mt-1 block capitalize">
                {application.accountstatus?.replaceAll('_', ' ') || 'No linked account'}
              </span>
              {application.accountstatus === 'under_review' && application.account_status_reason && (
                <span className="mt-1 block ui-card-body">
                  Internal note: {application.account_status_reason}
                </span>
              )}
              {application.accountstatus === 'suspended' && application.account_status_reason && (
                <span className="mt-1.5 block rounded-lg px-3 py-2 ui-feedback-error">
                  Reason: {application.account_status_reason}
                </span>
              )}
            </div>

            <div>
              <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)] block">
                Phone
              </span>
              <span className="ui-card-title text-sm mt-1 block">
                {application.contactphone || application.contact_info || 'Not provided'}
              </span>
            </div>

            <div>
              <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)] block">
                Submitted
              </span>
              <span className="ui-card-title text-sm mt-1 block">
                {new Date(application.createdat).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)] block">
              Documents
            </span>

            {documentMessage && (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 ui-card-body">
                {documentMessage}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {([
                {
                  key: 'permit',
                  label: 'Business permit',
                  icon: FileText,
                  url: application.business_permit_url,
                },
                {
                  key: 'ownership',
                  label: 'Proof of ownership',
                  icon: FileText,
                  url: application.proof_of_ownership_url,
                },
                {
                  key: 'validid',
                  label: 'Valid ID',
                  icon: IdCard,
                  url: application.valid_id_url,
                },
                {
                  key: 'livecapture',
                  label: 'Live verification capture',
                  icon: Camera,
                  url: application.liveness_snapshot_url || application.live_selfie_url,
                },
              ] as const).map((doc) => {
                const Icon = doc.icon;
                const hasDocument = Boolean(doc.url);
                return (
                  <button
                    key={doc.key}
                    type="button"
                    disabled={!hasDocument}
                    onClick={() =>
                      hasDocument
                        ? openDocument(doc.url, doc.label)
                        : setDocumentMessage(`${doc.label} was not uploaded with this application.`)
                    }
                    className={`min-h-11 p-3.5 rounded-xl border bg-[var(--color-surface)] flex items-center justify-between gap-2 text-left transition-all ${
                      hasDocument
                        ? 'border-[var(--color-border)] hover:border-[var(--field-focus)] cursor-pointer group'
                        : 'border-[var(--color-border)] opacity-60 cursor-default'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)] flex items-center justify-center flex-shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="min-w-0">
                        <span className="ui-card-title text-sm truncate block">
                          {doc.label}
                        </span>
                        {!hasDocument && (
                          <span className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                            Not uploaded
                          </span>
                        )}
                      </span>
                    </div>
                    {hasDocument && (
                      <Eye className="w-4 h-4 text-[var(--color-text-secondary)] group-hover:text-[var(--color-title)] flex-shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">Liveness</span>
                <span className={`rounded-full px-2.5 py-1 ui-feedback border uppercase ${
                  application.livenessstatus === 'passed'
                    ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]'
                    : application.livenessstatus === 'flagged'
                      ? 'bg-[var(--color-bg)] text-[var(--color-title)] border-[var(--color-border)]'
                      : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger-border)]'
                }`}>
                  {application.livenessstatus || 'pending'}
                </span>
                <span className="ui-card-body">
                  Attempts: {application.livenessattempts || 0}
                </span>
              </div>
                {status === 'pending' && application.livenessstatus !== 'passed' && (
                  <p className="rounded-lg px-3 py-2 ui-feedback-error">
                    Live verification must pass before this application can be approved.
                  </p>
                )}
              {application.livenessflaggedreasons?.length ? (
                <p className="ui-card-body font-medium text-amber-800 dark:text-amber-300">
                  Flags: {application.livenessflaggedreasons.join(', ')}
                </p>
              ) : (
                <p className="ui-card-body">No review flags.</p>
              )}
              {application.livenesscheckedat && (
                <p className="ui-feedback text-[var(--color-text-secondary)]">
                  Checked {new Date(application.livenesscheckedat).toLocaleString()}
                </p>
              )}
            </div>
          </div>

          {notesDisplay?.kind === 'input' && (
            <div className="space-y-1.5">
              <label
                htmlFor="application-notes"
                className="ui-label"
              >
                Review notes <span className="text-[var(--color-danger)]">(required for rejection or changes)</span>
              </label>
              <textarea
                id="application-notes"
                rows={3}
                value={adminNotes}
                maxLength={500}
                onChange={(e) => {
                  setAdminNotes(e.target.value);
                  const validation = validateSafeText(e.target.value, { max: 500 });
                  setNotesError(validation.ok ? '' : validation.error);
                }}
                disabled={status === 'approved' || status === 'rejected'}
                placeholder="Add notes for rejection, changes, or other review context."
                className="ui-field min-h-24 rounded-2xl"
              />
              {notesError && <p role="alert" className="rounded-lg px-3 py-2 ui-feedback-error">{notesError}</p>}
              <p className="text-right ui-feedback text-[var(--color-text-secondary)]">{adminNotes.length}/500</p>
            </div>
          )}

          {notesDisplay?.kind === 'reason' && (
            <div className="border-l-2 border-[var(--color-danger)] bg-[var(--color-danger-bg)] px-4 py-3 rounded-r-xl">
              <h2 className="ui-label text-[var(--color-danger)]">
                {status === 'rejected' ? 'Rejection reason' : 'Requested changes'}
              </h2>
              <p className="mt-1 whitespace-pre-wrap ui-card-body text-[var(--color-danger)]">
                {notesDisplay.reason}
              </p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-[var(--color-bg)] border-t border-[var(--color-border)] flex items-center justify-end gap-2.5 flex-wrap">
          {status === 'pending' && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={handleStartReview}
                className="btn-secondary disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Start Review
              </button>
              <button
                type="button"
                disabled={submitting || !adminNotes.trim() || Boolean(notesError)}
                onClick={handleReject}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-5 py-2.5 text-[length:var(--font-btn)] font-medium text-white transition-colors hover:bg-rose-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Reject
              </button>
            </>
          )}
          {status === 'under_review' && (
            <>
              <button
                type="button"
                disabled={submitting || !adminNotes.trim() || Boolean(notesError)}
                onClick={handleRequestChanges}
                className="btn-secondary disabled:opacity-50"
              >
                Request Changes
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleMoveToApproval}
                className="btn-primary disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Move to Approval
              </button>
            </>
          )}
          {status === 'for_approval' && (
            <>
              <button
                type="button"
                disabled={submitting || !adminNotes.trim() || Boolean(notesError)}
                onClick={handleReject}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-5 py-2.5 text-[length:var(--font-btn)] font-medium text-white transition-colors hover:bg-rose-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={submitting || application.livenessstatus !== 'passed'}
                title={application.livenessstatus !== 'passed' ? 'Live verification must pass before approval.' : undefined}
                onClick={handleApprove}
                className="btn-primary disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Approve
              </button>
            </>
          )}
          {status === 'approved' && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleApprove}
              className="btn-secondary disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Resend PIN
            </button>
          )}
        </div>
      </div>

      {previewDocument && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreviewDocument(null);
          }}
        >
          <div ref={previewDialogRef} role="dialog" aria-modal="true" aria-labelledby="application-document-title" className="ui-modal flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden !p-0">
            <div className="flex flex-shrink-0 items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
              <h3 id="application-document-title" className="ui-modal-title">
                {previewDocument.title}
              </h3>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-full px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setZoomLevel(Math.max(0.5, zoomLevel - 0.25))}
                    className="flex min-h-9 min-w-9 items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-title)] rounded-full transition-colors cursor-pointer"
                    title="Zoom out"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="ui-label w-12 text-center">
                    {Math.round(zoomLevel * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomLevel(Math.min(3, zoomLevel + 0.25))}
                    className="flex min-h-9 min-w-9 items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-title)] rounded-full transition-colors cursor-pointer"
                    title="Zoom in"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomLevel(1)}
                    className="flex min-h-9 min-w-9 items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-title)] rounded-full transition-colors cursor-pointer"
                    title="Reset zoom"
                    aria-label="Reset zoom"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-6 bg-[var(--color-bg)] flex justify-center items-start">
              {(() => {
                let isPdf = false;
                try {
                  isPdf = new URL(previewDocument.url, window.location.origin).pathname.toLowerCase().endsWith('.pdf');
                } catch {
                  isPdf = previewDocument.url.toLowerCase().includes('.pdf');
                }
                return isPdf ? (
                  <iframe
                    src={previewDocument.url}
                    className="border border-[var(--color-border)] bg-white rounded-2xl shadow-lg w-full max-w-4xl min-h-[800px]"
                    title={`Preview ${previewDocument.title}`}
                  />
                ) : (
                  <img
                    src={previewDocument.url}
                    alt={previewDocument.title}
                    className="max-w-full object-contain bg-white rounded-2xl shadow-lg transition-transform duration-200"
                    style={{ transform: `scale(${zoomLevel})` }}
                  />
                );
              })()}
            </div>
            <div className="flex flex-shrink-0 justify-end border-t border-[var(--color-border)] px-6 py-3">
              <button type="button" onClick={() => setPreviewDocument(null)} className="btn-secondary">
                Close preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
