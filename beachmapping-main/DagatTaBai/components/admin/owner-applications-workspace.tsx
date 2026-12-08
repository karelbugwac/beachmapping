'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronDown,
  ExternalLink,
  Eye,
  FileText,
  Hash,
  MapPin,
  Maximize2,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import { filterAdminSearchInput, SAFE_TEXT_MESSAGES } from '@/lib/validation/safe-text';

type ApplicationStatus = 'pending' | 'under_review' | 'for_approval' | 'approved' | 'rejected';
type ProcessedStatus = Exclude<ApplicationStatus, 'pending' | 'under_review' | 'for_approval'>;
type DocumentReviewStatus = 'unreviewed' | 'verified' | 'flagged';
type InlineFeedbackTone = 'amber' | 'green' | 'red';

interface ApplicationDocumentItem {
  id: string;
  name: string;
  filename: string;
  uploaded: boolean;
  sizeLabel?: string | null;
  url?: string | null;
  downloadUrl?: string | null;
  fileType?: 'image' | 'pdf' | 'unknown' | null;
}

interface OwnerApplication {
  id: string;
  name: string;
  email: string;
  beach: string;
  submittedAt: string | null;
  status: ApplicationStatus;
  serverStatus: string;
  statusUpdatedAt: string;
  accountActive: boolean;
  decisionReason?: string;
  documents: ApplicationDocumentItem[];
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function mapApplicationRecord(record: Record<string, unknown>): OwnerApplication {
  const rawStatus = stringValue(record.status);
  const validStatuses: ApplicationStatus[] = ['pending', 'under_review', 'for_approval', 'approved', 'rejected'];
  const status: ApplicationStatus = validStatuses.includes(rawStatus as ApplicationStatus)
    ? (rawStatus as ApplicationStatus)
    : 'pending';
  const submittedAt = stringValue(record.createdat) || null;
  return {
    id: stringValue(record.id),
    name: stringValue(record.applicantfullname || record.applicant_name),
    email: stringValue(record.applicantemail),
    beach: stringValue(record.beachname || record.businessname),
    submittedAt,
    status,
    serverStatus: rawStatus,
    statusUpdatedAt: stringValue(record.statusupdatedat) || submittedAt || '',
    accountActive: record.accountstatus === 'active',
    documents: [
      { id: 'permit', name: 'Business permit', filename: stringValue(record.businesspermitpath).split('/').pop() || 'Business permit', uploaded: Boolean(record.businesspermitpath) },
      { id: 'ownership', name: 'Proof of ownership', filename: stringValue(record.proofofownershippath).split('/').pop() || 'Proof of ownership', uploaded: Boolean(record.proofofownershippath) },
      { id: 'id_photo', name: 'ID photo', filename: stringValue(record.livenesssnapshotpath).split('/').pop() || 'ID photo', uploaded: Boolean(record.livenesssnapshotpath) },
    ],
  };
}

async function loadApplications(): Promise<OwnerApplication[]> {
  const response = await fetch('/api/applications', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data?.applications)) {
    throw new Error(data?.error || 'Could not load applications.');
  }
  return data.applications.map((record: unknown) => mapApplicationRecord(record as Record<string, unknown>));
}

async function updateApplicationStatus(
  application: OwnerApplication,
  status: ApplicationStatus,
  reason?: string
): Promise<OwnerApplication> {
  let currentStatus = application.serverStatus;
  let statusUpdatedAt = application.statusUpdatedAt;

  // Handle workflow progression
  if (currentStatus === 'pending' && status === 'under_review') {
    const reviewResponse = await fetch(`/api/admin/applications/${application.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start_review', expected_status_updated_at: statusUpdatedAt }),
    });
    const reviewData = await reviewResponse.json();
    if (!reviewResponse.ok) throw new Error(reviewData.error || 'Could not start application review.');
    currentStatus = 'under_review';
    statusUpdatedAt = stringValue(reviewData.application?.statusupdatedat) || statusUpdatedAt;
  }

  if (currentStatus === 'under_review' && status === 'for_approval') {
    const response = await fetch(`/api/admin/applications/${application.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'move_to_approval',
        expected_status_updated_at: statusUpdatedAt,
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not move to approval.');
    return {
      ...application,
      status,
      serverStatus: status,
      statusUpdatedAt: stringValue(data.application?.statusupdatedat) || statusUpdatedAt,
    };
  }

  // Final decision (approve/reject)
  const response = await fetch(`/api/admin/applications/${application.id}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: status === 'approved' ? 'approve' : 'reject',
      note: status === 'rejected' ? reason || 'Application rejected by administrator.' : '',
      expected_status_updated_at: statusUpdatedAt,
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Could not ${status} application.`);
  return {
    ...application,
    status,
    serverStatus: status,
    statusUpdatedAt: stringValue(data.application?.statusupdatedat) || statusUpdatedAt,
    accountActive: status === 'approved',
    decisionReason: status === 'rejected' ? reason : undefined,
  };
}

async function requestDocumentUpload(
  application: OwnerApplication,
  documentName: string
): Promise<OwnerApplication> {
  if (application.serverStatus === 'needs_changes') {
    return application;
  }

  let currentStatus = application.serverStatus;
  let statusUpdatedAt = application.statusUpdatedAt;
  if (currentStatus === 'pending') {
    const reviewResponse = await fetch(`/api/admin/applications/${application.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start_review', expected_status_updated_at: statusUpdatedAt }),
    });
    const reviewData = await reviewResponse.json();
    if (!reviewResponse.ok) throw new Error(reviewData.error || 'Could not start application review.');
    currentStatus = 'under_review';
    statusUpdatedAt = stringValue(reviewData.application?.statusupdatedat) || statusUpdatedAt;
  }

  const response = await fetch(`/api/admin/applications/${application.id}/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'request_changes',
      note: `Please upload your missing ${documentName}.`,
      expected_status_updated_at: statusUpdatedAt,
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not send upload request.');

  return {
    ...application,
    serverStatus: stringValue(data.application?.status) || 'needs_changes',
    statusUpdatedAt: stringValue(data.application?.statusupdatedat) || statusUpdatedAt,
  };
}

function displayValue(value: string | null | undefined, placeholder: string) {
  return value?.trim() || placeholder;
}

function formatSubmittedDate(value: string | null) {
  if (!value) return '[Date]';
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
  const date = new Date(dateValue);
  return Number.isNaN(date.getTime())
    ? '[Date]'
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDaysAgo(value: string | null): string {
  if (!value) return '';
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}

function ApplicantAvatar({ name, weightClass = 'font-bold' }: { name: string; weightClass?: 'font-bold' | 'font-medium' }) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <span aria-label={`${displayValue(name, 'Applicant name')} initial: ${initial}`} className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] text-sm ${weightClass} text-[var(--color-title)]`}>
      {initial}
    </span>
  );
}

function useDialog(open: boolean, close: () => void, paused = false) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  const pausedRef = useRef(paused);

  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href]')?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (pausedRef.current) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href]'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  return dialogRef;
}

function ApplicationTable({
  applications,
  onView,
  pending = false,
  onDecision,
}: {
  applications: OwnerApplication[];
  onView: (application: OwnerApplication, trigger: HTMLButtonElement) => void;
  pending?: boolean;
  onDecision?: (application: OwnerApplication, status: ProcessedStatus) => void;
}) {
  if (!applications.length) {
    return <p className="px-5 py-10 text-center text-sm text-[var(--color-text-secondary)]">No applications found</p>;
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[700px] text-left">
          <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-secondary)]">
            <tr>
              <th className="px-5 py-3">APPLICANT</th>
              <th className="px-4 py-3">BEACH</th>
              <th className="px-4 py-3">SUBMITTED</th>
              <th className="px-5 py-3 text-right">ACTIONS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {applications.map((application) => (
              <tr key={application.id} className="transition-colors hover:bg-[var(--color-bg)] focus-within:bg-[var(--color-bg)]">
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <ApplicantAvatar name={application.name} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--color-title)]">{displayValue(application.name, '[Applicant name]')}</p>
                      <p className="truncate text-xs text-[var(--color-text-secondary)]">{displayValue(application.email, '[email]')}</p>
                      {!pending && application.accountActive && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-success)]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-success)]" aria-hidden="true" />Account active
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="max-w-56 truncate px-4 py-3.5 text-sm font-medium text-[var(--color-title)]" title={application.beach}>{displayValue(application.beach, '[Beach name]')}</td>
                <td className="whitespace-nowrap px-4 py-3.5 text-sm text-[var(--color-text-secondary)]">{formatSubmittedDate(application.submittedAt)}</td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end gap-2">
                    {pending && onDecision && (
                      <>
                        <button type="button" onClick={() => onDecision(application, 'rejected')} className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-md)] px-3 text-sm font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]">
                          <X className="h-4 w-4" aria-hidden="true" />Reject
                        </button>
                        <button type="button" onClick={() => onDecision(application, 'approved')} className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-md)] bg-[var(--color-success)] px-3 text-sm font-semibold text-[var(--color-surface)] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]">
                          <Check className="h-4 w-4" aria-hidden="true" />Approve
                        </button>
                      </>
                    )}
                    <button type="button" onClick={(event) => onView(application, event.currentTarget)} className="btn-secondary min-h-11 gap-1.5 px-3">
                      <Eye className="h-4 w-4" aria-hidden="true" />View
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 p-3 md:hidden">
        {applications.map((application) => (
          <article key={application.id} className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="flex min-w-0 items-center gap-3">
              <ApplicantAvatar name={application.name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--color-title)]">{displayValue(application.name, '[Applicant name]')}</p>
                <p className="truncate text-xs text-[var(--color-text-secondary)]">{displayValue(application.email, '[email]')}</p>
              </div>
            </div>
            <p className="mt-3 truncate text-sm font-medium text-[var(--color-title)]">{displayValue(application.beach, '[Beach name]')}</p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{formatSubmittedDate(application.submittedAt)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {pending && onDecision && (
                <>
                  <button type="button" onClick={() => onDecision(application, 'rejected')} className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-md)] px-3 text-sm font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]"><X className="h-4 w-4" aria-hidden="true" />Reject</button>
                  <button type="button" onClick={() => onDecision(application, 'approved')} className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-md)] bg-[var(--color-success)] px-3 text-sm font-semibold text-[var(--color-surface)]"><Check className="h-4 w-4" aria-hidden="true" />Approve</button>
                </>
              )}
              <button type="button" onClick={(event) => onView(application, event.currentTarget)} className="btn-secondary min-h-11 gap-1.5 px-3"><Eye className="h-4 w-4" aria-hidden="true" />View</button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export default function OwnerApplicationsWorkspace() {
  const [applications, setApplications] = useState<OwnerApplication[]>([]);
  const [search, setSearch] = useState('');
  const [searchError, setSearchError] = useState('');
  const [activeTab, setActiveTab] = useState<ApplicationStatus>('approved');
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [decision, setDecision] = useState<{ application: OwnerApplication; status: ProcessedStatus } | null>(null);
  const [reason, setReason] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<OwnerApplication | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<ApplicationDocumentItem | null>(null);
  const [docReviewsByApp, setDocReviewsByApp] = useState<Record<string, Record<string, DocumentReviewStatus>>>({});
  const [requestedUploadByApp, setRequestedUploadByApp] = useState<Record<string, Record<string, boolean>>>({});
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [inlineFeedback, setInlineFeedback] = useState<{ tone: InlineFeedbackTone; text: string } | null>(null);
  const [copiedAppId, setCopiedAppId] = useState(false);
  const [requestingDocId, setRequestingDocId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState('');
  const lastTrigger = useRef<HTMLElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeDetails = () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopiedAppId(false);
    setInlineFeedback(null);
    setExpandedDocId(null);
    setRequestingDocId(null);
    setSelectedDocument(null);
    setSelectedApplication(null);
    requestAnimationFrame(() => lastTrigger.current?.focus());
  };
  const decisionDialogRef = useDialog(Boolean(decision), () => setDecision(null));
  const documentDialogRef = useDialog(Boolean(selectedDocument), () => setSelectedDocument(null), Boolean(decision));
  const detailsDialogRef = useDialog(
    Boolean(selectedApplication),
    closeDetails,
    Boolean(selectedDocument || decision)
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    void loadApplications().then((items) => {
      setApplications(items);
      setLoading(false);
    });
  }, []);

  const stats = useMemo(() => ({
    pending: applications.filter((item) => item.status === 'pending').length,
    under_review: applications.filter((item) => item.status === 'under_review').length,
    for_approval: applications.filter((item) => item.status === 'for_approval').length,
    approved: applications.filter((item) => item.status === 'approved').length,
    rejected: applications.filter((item) => item.status === 'rejected').length,
    total: applications.length,
  }), [applications]);

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return applications.filter((application) =>
      !normalized || [application.name, application.email, application.beach]
        .some((value) => value.toLowerCase().includes(normalized))
    );
  }, [applications, search]);

  const pendingApplications = filtered.filter((application) => application.status === 'pending');
  const underReviewApplications = filtered.filter((application) => application.status === 'under_review');
  const forApprovalApplications = filtered.filter((application) => application.status === 'for_approval');
  const processedApplications = filtered.filter((application) => application.status === activeTab);
  const displayedProcessed = showAll ? processedApplications : processedApplications.slice(0, 5);

  const handleSearch = (value: string) => {
    const safeValue = filterAdminSearchInput(value);
    setSearch(safeValue.value);
    setSearchError(safeValue.rejected ? SAFE_TEXT_MESSAGES.invalid : '');
  };

  const refresh = async () => {
    setRefreshing(true);
    const items = await loadApplications();
    setApplications(items);
    setRefreshing(false);
    showToast('Applications refreshed.', 'success');
  };

  const openDecision = (application: OwnerApplication, status: ProcessedStatus) => {
    setReason('');
    setDecision({ application, status });
  };

  const confirmDecision = async () => {
    if (!decision) return;
    setDecisionBusy(true);
    try {
      const updated = await updateApplicationStatus(decision.application, decision.status, reason.trim());
      setApplications((current) => current.map((item) => item.id === updated.id ? updated : item));
      setSelectedApplication((current) => current?.id === updated.id ? null : current);
      setSelectedDocument(null);
      setInlineFeedback(null);
      setDecision(null);
      setShowAll(false);
      setToastMessage(`${displayValue(updated.name, 'Application')} ${updated.status}.`);
      showToast(`${displayValue(updated.name, 'Application')} ${updated.status}.`, 'success');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Could not update application.';
      setInlineFeedback({ tone: 'red', text: message });
      setDecision(null);
      showToast(message, 'error');
    } finally {
      setDecisionBusy(false);
    }
  };

  const findNextReviewableDocId = (
    documents: ApplicationDocumentItem[],
    currentDocId: string,
    reviews: Record<string, DocumentReviewStatus>,
    requested: Record<string, boolean>
  ): string | null => {
    if (!documents.length) return null;
    const startIndex = Math.max(0, documents.findIndex((item) => item.id === currentDocId));
    const ordered = [
      ...documents.slice(startIndex + 1),
      ...documents.slice(0, startIndex),
    ];
    const nextUploadedUnreviewed = ordered.find(
      (doc) => doc.uploaded && reviews[doc.id] !== 'verified' && reviews[doc.id] !== 'flagged'
    );
    if (nextUploadedUnreviewed) return nextUploadedUnreviewed.id;
    const nextMissingUnrequested = ordered.find(
      (doc) => !doc.uploaded && !requested[doc.id]
    );
    return nextMissingUnrequested?.id ?? null;
  };

  const openDetails = async (application: OwnerApplication, trigger: HTMLButtonElement) => {
    lastTrigger.current = trigger;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopiedAppId(false);
    setInlineFeedback(null);
    setRequestingDocId(null);

    setExpandedDocId(null);
    setSelectedApplication(application);
    setDetailsLoading(true);
    try {
      const response = await fetch(`/api/admin/applications/${application.id}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || !data?.application) {
        throw new Error(data?.error || 'Could not load application documents.');
      }

      const signedDocuments = data.application.documents || {};
      const documentFields = [
        { id: 'permit', name: 'Business permit', asset: signedDocuments.permit },
        { id: 'ownership', name: 'Proof of ownership', asset: signedDocuments.ownership },
        { id: 'id_photo', name: 'ID photo', asset: signedDocuments.id_photo || signedDocuments.valid_id },
      ];
      setSelectedApplication((current) => current?.id === application.id ? {
        ...current,
        accountActive: data.application.accountstatus === 'active',
        documents: documentFields.map(({ id, name, asset }) => {
          const existing = application.documents.find((item) => item.id === id);
          return {
            id,
            name,
            filename: existing?.filename || name,
            uploaded: Boolean(asset?.full_url),
            sizeLabel: typeof asset?.size_label === 'string' ? asset.size_label : null,
            url: asset?.full_url || null,
            downloadUrl: asset?.download_url || null,
            fileType: asset?.file_type || null,
          };
        }),
      } : current);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Could not load application documents.';
      setInlineFeedback({ tone: 'red', text: message });
      showToast(message, 'error');
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleCopyApplicationId = async (applicationId: string) => {
    try {
      await navigator.clipboard?.writeText(applicationId);
      setCopiedAppId(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedAppId(false), 1800);
    } catch {
      setInlineFeedback({ tone: 'amber', text: 'Could not copy application ID.' });
    }
  };

  const handleDocumentReview = (docId: string, nextStatus: 'verified' | 'flagged') => {
    if (!selectedApplication) return;
    const currentReviews = docReviewsByApp[selectedApplication.id] || {};
    const currentRequested = requestedUploadByApp[selectedApplication.id] || {};
    const updatedReviews: Record<string, DocumentReviewStatus> = {
      ...currentReviews,
      [docId]: nextStatus,
    };

    setDocReviewsByApp((current) => ({
      ...current,
      [selectedApplication.id]: updatedReviews,
    }));

    const allVerifiedNow = selectedApplication.documents.every(
      (doc) => doc.uploaded && updatedReviews[doc.id] === 'verified'
    );
    if (allVerifiedNow || inlineFeedback?.tone === 'amber') {
      setInlineFeedback(null);
    }

    const nextDocId = findNextReviewableDocId(
      selectedApplication.documents,
      docId,
      updatedReviews,
      currentRequested
    );
    setExpandedDocId(nextDocId);
  };

  const handleRequestUpload = async (doc: ApplicationDocumentItem) => {
    if (!selectedApplication || requestingDocId) return;
    setRequestingDocId(doc.id);
    try {
      const updatedApp = await requestDocumentUpload(selectedApplication, doc.name);
      setApplications((current) => current.map((item) => (item.id === updatedApp.id ? updatedApp : item)));
      setSelectedApplication((current) => (current?.id === updatedApp.id ? updatedApp : current));

      const currentReviews = docReviewsByApp[selectedApplication.id] || {};
      const currentRequested = requestedUploadByApp[selectedApplication.id] || {};
      const updatedRequested = { ...currentRequested, [doc.id]: true };
      setRequestedUploadByApp((current) => ({
        ...current,
        [selectedApplication.id]: updatedRequested,
      }));
      setInlineFeedback({ tone: 'green', text: 'Request sent to the applicant.' });
      setExpandedDocId(
        findNextReviewableDocId(selectedApplication.documents, doc.id, currentReviews, updatedRequested)
      );
    } catch (error: unknown) {
      setInlineFeedback({
        tone: 'red',
        text: error instanceof Error ? error.message : 'Could not send upload request.',
      });
    } finally {
      setRequestingDocId(null);
    }
  };

  const selectedDocReviews = selectedApplication ? (docReviewsByApp[selectedApplication.id] || {}) : {};
  const selectedRequestedDocs = selectedApplication ? (requestedUploadByApp[selectedApplication.id] || {}) : {};
  const reviewedDocCount = selectedApplication
    ? selectedApplication.documents.filter(
        (doc) => doc.uploaded && (selectedDocReviews[doc.id] === 'verified' || selectedDocReviews[doc.id] === 'flagged')
      ).length
    : 0;
  const allDocumentsVerified = selectedApplication
    ? selectedApplication.documents.length > 0 &&
      selectedApplication.documents.every((doc) => doc.uploaded && selectedDocReviews[doc.id] === 'verified')
    : false;

  const handleApproveFromModal = () => {
    if (!selectedApplication) return;
    if (!allDocumentsVerified) {
      const remaining = selectedApplication.documents.filter(
        (doc) => !doc.uploaded || selectedDocReviews[doc.id] !== 'verified'
      );
      const flaggedOnly = remaining.length > 0 && remaining.every(
        (doc) => doc.uploaded && selectedDocReviews[doc.id] === 'flagged'
      );
      setInlineFeedback({
        tone: 'amber',
        text: flaggedOnly
          ? `${remaining.length} flagged ${remaining.length === 1 ? 'document needs' : 'documents need'} review before you can approve.`
          : `${remaining.length} ${remaining.length === 1 ? 'document' : 'documents'} left to verify before you can approve.`,
      });
      return;
    }
    setInlineFeedback(null);
    openDecision(selectedApplication, 'approved');
  };

  const getActiveTabCount = () => {
    switch (activeTab) {
      case 'pending': return stats.pending;
      case 'under_review': return stats.under_review;
      case 'for_approval': return stats.for_approval;
      case 'approved': return stats.approved;
      case 'rejected': return stats.rejected;
      default: return 0;
    }
  };
  const activeTabCount = getActiveTabCount();

  return (
    <main className="mx-auto max-w-[68.75rem] space-y-6">
      <header className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="ui-page-title text-[length:var(--font-h1)]">Owner Applications</h1>
          <p className="mt-1 text-[length:var(--font-body)] text-[var(--color-text-secondary)]">Review permits and manage beach owner applications.</p>
        </div>
        <div className="flex w-full items-center gap-3 md:max-w-[31rem]">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search applicant or beach</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]" strokeWidth={2} aria-hidden="true" />
            <input type="search" value={search} onChange={(event) => handleSearch(event.target.value)} placeholder="Search applicant or beach..." aria-label="Search applicant or beach" className="ui-field h-12 !min-h-12 !rounded-full !pl-11" />
            {searchError && <span role="alert" className="absolute left-4 top-full mt-1 text-xs text-[var(--color-danger)]">{searchError}</span>}
          </label>
          <button type="button" onClick={() => void refresh()} disabled={refreshing} className="btn-secondary min-h-12 shrink-0 gap-2 !rounded-full px-4" aria-label="Refresh applications">
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} strokeWidth={2} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </header>

      <section aria-label="Application status overview">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => { setActiveTab('pending'); setShowAll(false); }}
            className={`ui-card p-4 text-left transition-all ${activeTab === 'pending' ? 'ring-2 ring-[var(--field-focus)]' : 'hover:bg-[var(--color-bg)]'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-text-secondary)]">Pending</span>
              <span className="text-2xl font-bold text-[var(--color-title)]">{stats.pending}</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('under_review'); setShowAll(false); }}
            className={`ui-card p-4 text-left transition-all ${activeTab === 'under_review' ? 'ring-2 ring-[var(--field-focus)]' : 'hover:bg-[var(--color-bg)]'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-text-secondary)]">Under Review</span>
              <span className="text-2xl font-bold text-[var(--color-title)]">{stats.under_review}</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('for_approval'); setShowAll(false); }}
            className={`ui-card p-4 text-left transition-all ${activeTab === 'for_approval' ? 'ring-2 ring-[var(--field-focus)]' : 'hover:bg-[var(--color-bg)]'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-text-secondary)]">For Approval</span>
              <span className="text-2xl font-bold text-[var(--color-title)]">{stats.for_approval}</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('approved'); setShowAll(false); }}
            className={`ui-card p-4 text-left transition-all ${activeTab === 'approved' ? 'ring-2 ring-[var(--field-focus)]' : 'hover:bg-[var(--color-bg)]'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-text-secondary)]">Approved</span>
              <span className="text-2xl font-bold text-[var(--color-success)]">{stats.approved}</span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('rejected'); setShowAll(false); }}
            className={`ui-card p-4 text-left transition-all ${activeTab === 'rejected' ? 'ring-2 ring-[var(--field-focus)]' : 'hover:bg-[var(--color-bg)]'}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-text-secondary)]">Rejected</span>
              <span className="text-2xl font-bold text-[var(--color-danger)]">{stats.rejected}</span>
            </div>
          </button>
        </div>

        <div className="ui-surface mt-4 overflow-hidden">
          <div role="tabpanel" aria-label={`${activeTab} applications`}>
            {loading ? (
              <div className="space-y-3 p-5" role="status" aria-label="Loading applications">
                <div className="skeleton h-12 w-full" />
                <div className="skeleton h-12 w-full" />
              </div>
            ) : (
              <ApplicationTable applications={displayedProcessed} onView={openDetails} />
            )}
          </div>
          {processedApplications.length > 0 && (
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-5 py-3">
              <p className="text-sm text-[var(--color-text-secondary)]">Showing {displayedProcessed.length} of {activeTabCount}</p>
              {processedApplications.length > 5 && (
                <button type="button" onClick={() => setShowAll((value) => !value)} className="btn-secondary min-h-11">
                  {showAll ? 'Show fewer' : `Show all ${activeTabCount}`}
                </button>
              )}
            </footer>
          )}
        </div>
      </section>

      {toastMessage && (
        <div role="status" aria-live="polite" className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-4 py-3 text-sm font-medium text-[var(--color-success)] shadow-[var(--shadow-soft)]">
          <span>{toastMessage}</span>
          <button type="button" onClick={() => setToastMessage('')} className="min-h-11 min-w-11" aria-label="Dismiss message"><X className="mx-auto h-4 w-4" /></button>
        </div>
      )}

      {decision && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--color-title)]/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setDecision(null); }}>
          <div ref={decisionDialogRef} role="dialog" aria-modal="true" aria-labelledby="decision-title" className="ui-modal w-full max-w-md p-5">
            <h2 id="decision-title" className="ui-card-title text-lg">{decision.status === 'approved' ? 'Approve application?' : 'Reject application?'}</h2>
            <p className="mt-2 text-sm text-[var(--color-text-secondary)]">{displayValue(decision.application.name, '[Applicant name]')} - {displayValue(decision.application.beach, '[Beach name]')}</p>
            {decision.status === 'rejected' && (
              <label className="mt-4 block text-sm font-medium text-[var(--color-title)]">
                Optional reason
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3} className="ui-field mt-2 block w-full resize-y" placeholder="Add a reason for the applicant..." />
              </label>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDecision(null)} className="btn-secondary min-h-11">Cancel</button>
              <button type="button" onClick={() => void confirmDecision()} disabled={decisionBusy} className={`inline-flex min-h-11 items-center rounded-[var(--radius-md)] px-4 text-sm font-semibold text-[var(--color-surface)] disabled:opacity-50 ${decision.status === 'approved' ? 'bg-[var(--color-success)]' : 'bg-[var(--color-danger)]'}`}>
                {decisionBusy ? 'Saving...' : `Confirm ${decision.status}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedApplication && (() => {
        const getStatusPillClass = (status: ApplicationStatus) => {
          switch (status) {
            case 'approved':
              return 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]';
            case 'rejected':
              return 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]';
            case 'under_review':
              return 'border-brand-sun-300 bg-brand-sun-100 text-amber-800 dark:border-brand-sun-500/40 dark:bg-brand-sun-700/20 dark:text-brand-sun-200';
            case 'for_approval':
              return 'border-brand-sun-300 bg-brand-sun-100 text-amber-800 dark:border-brand-sun-500/40 dark:bg-brand-sun-700/20 dark:text-brand-sun-200';
            default:
              return 'border-brand-sun-300 bg-brand-sun-100 text-amber-800 dark:border-brand-sun-500/40 dark:bg-brand-sun-700/20 dark:text-brand-sun-200';
          }
        };
        const getStatusPillLabel = (status: ApplicationStatus) => {
          switch (status) {
            case 'approved': return 'Approved';
            case 'rejected': return 'Rejected';
            case 'under_review': return 'Under Review';
            case 'for_approval': return 'For Approval';
            default: return 'Pending';
          }
        };
        const statusPillClass = getStatusPillClass(selectedApplication.status);
        const statusPillLabel = getStatusPillLabel(selectedApplication.status);
        const daysAgoLabel = formatDaysAgo(selectedApplication.submittedAt);
        const shortApplicationId = selectedApplication.id ? `${selectedApplication.id.slice(0, 8)}…` : '—';

        return (
          <div
            className="fixed inset-0 z-[60] flex items-end justify-center bg-[var(--color-title)]/50 p-0 sm:items-center sm:p-4"
            onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetails(); }}
          >
            <div
              ref={detailsDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="application-details-title"
              className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl rounded-b-none border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] shadow-[var(--shadow-soft)] sm:max-h-[90dvh] sm:max-w-[560px] sm:rounded-2xl"
            >
              {/* 1. Header */}
              <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-4 pb-3 sm:pt-5">
                <div className="flex min-w-0 items-center gap-3">
                  <ApplicantAvatar name={selectedApplication.name} weightClass="font-medium" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        id="application-details-title"
                        className="truncate font-heading text-base font-medium text-[var(--color-title)]"
                      >
                        {displayValue(selectedApplication.name, 'Applicant name')}
                      </h2>
                      <span className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusPillClass}`}>
                        {statusPillLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-normal text-[var(--color-text-secondary)]">
                      {displayValue(selectedApplication.email, 'No email provided')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeDetails}
                  aria-label="Close application review"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </header>

              {/* 2. Meta line */}
              <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 px-5 pb-3.5 text-[13px] font-normal text-[var(--color-text-secondary)]">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                  <span className="truncate text-[var(--color-title)]">{displayValue(selectedApplication.beach, 'No beach name')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                  <span>
                    {formatSubmittedDate(selectedApplication.submittedAt)}
                    {daysAgoLabel ? ` · ${daysAgoLabel}` : ''}
                  </span>
                </span>
                {selectedApplication.id && (
                  <button
                    type="button"
                    onClick={() => void handleCopyApplicationId(selectedApplication.id)}
                    aria-label={copiedAppId ? 'Application ID copied' : `Copy full application ID ${selectedApplication.id}`}
                    className="-my-1.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-1.5 text-[13px] font-normal text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg)] hover:text-[var(--color-title)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                  >
                    {copiedAppId ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--color-success)]" aria-hidden="true" />
                        <span className="font-medium text-[var(--color-success)]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Hash className="h-3.5 w-3.5 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                        <span className="tabular-nums">{shortApplicationId}</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* 3. Progress strip */}
              <div className="shrink-0 border-y border-[var(--color-border)] bg-[var(--color-bg)] px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-[var(--color-title)]">Documents</span>
                  <span className="font-normal tabular-nums text-[var(--color-text-secondary)]">
                    {reviewedDocCount} of {selectedApplication.documents.length} reviewed
                  </span>
                </div>
                <div
                  className="mt-2 grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${Math.max(1, selectedApplication.documents.length)}, minmax(0, 1fr))` }}
                  aria-hidden="true"
                >
                  {selectedApplication.documents.map((doc) => {
                    const docState = selectedDocReviews[doc.id];
                    const segmentColor = !doc.uploaded
                      ? 'bg-[var(--color-border)]'
                      : docState === 'verified'
                        ? 'bg-[var(--color-success)]'
                        : docState === 'flagged'
                          ? 'bg-[var(--color-danger)]'
                          : 'bg-[var(--color-border)]';
                    return <span key={doc.id} className={`h-1.5 rounded-full transition-colors ${segmentColor}`} />;
                  })}
                </div>
              </div>

              {/* 4. Document list (accordion, single expanded row) */}
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden px-5 py-4">
                {detailsLoading && (
                  <p className="text-xs font-normal text-[var(--color-text-secondary)]" role="status">
                    Loading document previews...
                  </p>
                )}

                {selectedApplication.documents.map((document) => {
                  const isExpanded = expandedDocId === document.id;
                  const reviewStatus = selectedDocReviews[document.id] || 'unreviewed';
                  const isMissing = !document.uploaded;
                  const wasRequested = Boolean(selectedRequestedDocs[document.id]);

                  const docPillClass = isMissing
                    ? 'border-brand-sun-300 bg-brand-sun-100 text-amber-800 dark:border-brand-sun-500/40 dark:bg-brand-sun-700/20 dark:text-brand-sun-200'
                    : reviewStatus === 'verified'
                      ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
                      : reviewStatus === 'flagged'
                        ? 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)]';

                  const docPillLabel = isMissing
                    ? 'Missing'
                    : reviewStatus === 'verified'
                      ? 'Verified'
                      : reviewStatus === 'flagged'
                        ? 'Flagged'
                        : 'Not reviewed';

                  const subtitleParts = [
                    isMissing ? 'No file uploaded' : document.filename,
                    !isMissing && document.sizeLabel
                      ? document.sizeLabel
                      : !isMissing && document.fileType === 'pdf'
                        ? 'PDF'
                        : !isMissing && document.fileType === 'image'
                          ? 'Image'
                          : null,
                  ].filter(Boolean);

                  return (
                    <div
                      key={document.id}
                      className={`overflow-hidden rounded-xl border transition-colors ${
                        isExpanded
                          ? 'border-[var(--field-focus)] bg-[var(--color-surface)]'
                          : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                      }`}
                    >
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={`application-doc-panel-${document.id}`}
                        onClick={() => setExpandedDocId((current) => (current === document.id ? null : document.id))}
                        className="flex min-h-[56px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--field-focus)] cursor-pointer"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg)] text-[var(--field-focus)]">
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-[var(--color-title)]">{document.name}</p>
                            <p className="truncate text-xs font-normal text-[var(--color-text-secondary)]">
                              {subtitleParts.join(' · ')}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${docPillClass}`}>
                            {docPillLabel}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 shrink-0 text-[var(--color-text-secondary)] transition-transform motion-reduce:transition-none ${isExpanded ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <div
                          id={`application-doc-panel-${document.id}`}
                          className="border-t border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-3.5"
                        >
                          {isMissing ? (
                            <div className="space-y-3">
                              <p className="text-xs font-normal text-[var(--color-text-secondary)]">
                                {wasRequested
                                  ? 'An upload request has been sent to this applicant.'
                                  : 'This document was not uploaded with the application.'}
                              </p>
                              <button
                                type="button"
                                onClick={() => void handleRequestUpload(document)}
                                disabled={requestingDocId === document.id}
                                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-brand-sun-300 bg-brand-sun-100 px-4 text-sm font-medium text-amber-800 transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:opacity-60 dark:border-brand-sun-500/40 dark:bg-brand-sun-700/20 dark:text-brand-sun-200 cursor-pointer"
                              >
                                <Send className="h-4 w-4" aria-hidden="true" />
                                {requestingDocId === document.id ? 'Sending request...' : 'Request upload'}
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <button
                                type="button"
                                onClick={() => setSelectedDocument(document)}
                                disabled={!document.url}
                                aria-label={`Open full preview of ${document.name}`}
                                className="group flex min-h-[44px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center transition-colors hover:border-[var(--field-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:cursor-default disabled:opacity-75 cursor-pointer"
                              >
                                {detailsLoading && !document.url ? (
                                  <span className="py-6 text-xs font-normal text-[var(--color-text-secondary)]">
                                    Loading preview...
                                  </span>
                                ) : document.url && document.fileType === 'image' ? (
                                  <>
                                    <Image
                                      src={document.url}
                                      alt={document.name}
                                      width={600}
                                      height={360}
                                      unoptimized
                                      className="max-h-44 w-full rounded-lg object-contain"
                                    />
                                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--field-focus)] group-hover:underline">
                                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      Tap to open full preview
                                    </span>
                                  </>
                                ) : document.url && document.fileType === 'pdf' ? (
                                  <div className="flex w-full items-center justify-between gap-3 py-2 text-left">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      <FileText className="h-5 w-5 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                                      <div className="min-w-0">
                                        <p className="truncate text-sm font-medium text-[var(--color-title)]">{document.filename}</p>
                                        <p className="text-xs font-normal text-[var(--color-text-secondary)]">Tap to open PDF viewer</p>
                                      </div>
                                    </div>
                                    <Maximize2 className="h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                                  </div>
                                ) : (
                                  <span className="py-4 text-xs font-normal text-[var(--color-text-secondary)]">
                                    {document.url ? 'Tap to open document preview' : 'Preview unavailable'}
                                  </span>
                                )}
                              </button>

                              <div className="grid grid-cols-2 gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleDocumentReview(document.id, 'verified')}
                                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[var(--color-success)] px-3 text-sm font-medium text-[var(--color-surface)] transition-all hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                  Mark verified
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDocumentReview(document.id, 'flagged')}
                                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--color-danger)] bg-[var(--color-surface)] px-3 text-sm font-medium text-[var(--color-danger)] transition-colors hover:bg-[var(--color-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                                >
                                  <X className="h-4 w-4" aria-hidden="true" />
                                  Flag issue
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 5. Inline message area */}
              {inlineFeedback && (
                <div className="shrink-0 px-5 pb-3">
                  <div
                    role={inlineFeedback.tone === 'red' ? 'alert' : 'status'}
                    className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      inlineFeedback.tone === 'green'
                        ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
                        : inlineFeedback.tone === 'red'
                          ? 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                          : 'border-brand-sun-300 bg-brand-sun-100 text-amber-800 dark:border-brand-sun-500/40 dark:bg-brand-sun-700/20 dark:text-brand-sun-200'
                    }`}
                  >
                    {inlineFeedback.tone === 'green' ? (
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{inlineFeedback.text}</span>
                  </div>
                </div>
              )}

              {/* 6. Sticky footer */}
              <footer className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-3.5">
                {selectedApplication.status === 'pending' ? (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openDecision(selectedApplication, 'rejected')}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 text-sm font-medium text-[var(--color-danger)] transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={handleApproveFromModal}
                      className={`inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--color-success)] px-4 text-sm font-medium text-[var(--color-surface)] transition-all hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer ${
                        allDocumentsVerified ? '' : 'opacity-50'
                      }`}
                    >
                      Approve application
                    </button>
                  </div>
                ) : selectedApplication.status === 'under_review' ? (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openDecision(selectedApplication, 'rejected')}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 text-sm font-medium text-[var(--color-danger)] transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        // Move to for_approval
                        void updateApplicationStatus(selectedApplication, 'for_approval' as ProcessedStatus).then((updated) => {
                          setApplications((current) => current.map((item) => item.id === updated.id ? updated : item));
                          setSelectedApplication(null);
                          showToast(`${displayValue(updated.name, 'Application')} moved to For Approval.`, 'success');
                        }).catch((error) => {
                          const message = error instanceof Error ? error.message : 'Could not update status.';
                          showToast(message, 'error');
                        });
                      }}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--color-success)] px-4 text-sm font-medium text-[var(--color-surface)] transition-all hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                    >
                      Move to For Approval
                    </button>
                  </div>
                ) : selectedApplication.status === 'for_approval' ? (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openDecision(selectedApplication, 'rejected')}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-4 text-sm font-medium text-[var(--color-danger)] transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => openDecision(selectedApplication, 'approved')}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-[var(--color-success)] px-4 text-sm font-medium text-[var(--color-surface)] transition-all hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                    >
                      Approve application
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-normal text-[var(--color-text-secondary)]">
                      This application has already been {selectedApplication.status}.
                    </span>
                    <button
                      type="button"
                      onClick={closeDetails}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 text-sm font-medium text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                )}
              </footer>
            </div>
          </div>
        );
      })()}

      {selectedDocument && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--color-title)]/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedDocument(null); }}>
          <div ref={documentDialogRef} role="dialog" aria-modal="true" aria-labelledby="document-preview-title" className="ui-modal flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden p-5">
            <div className="flex shrink-0 items-center justify-between gap-3">
              <h2 id="document-preview-title" className="font-heading text-base font-medium text-[var(--color-title)]">{selectedDocument.name}</h2>
              <button type="button" onClick={() => setSelectedDocument(null)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer" aria-label="Close document preview"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-4 flex min-h-48 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-center">
              <p className="text-xs font-medium text-[var(--color-text-secondary)]">{selectedDocument.filename}</p>
              {selectedDocument.url ? (
                selectedDocument.fileType === 'image' ? (
                  <Image src={selectedDocument.url} alt={selectedDocument.name} width={1200} height={900} unoptimized className="max-h-[60vh] max-w-full rounded-[var(--radius-md)] object-contain" />
                ) : selectedDocument.fileType === 'pdf' ? (
                  <iframe src={selectedDocument.url} title={selectedDocument.name} className="h-[60vh] w-full rounded-[var(--radius-md)] border-0 bg-[var(--color-surface)]" />
                ) : (
                  <p className="text-sm text-[var(--color-text-secondary)]">Preview is unavailable for this file type.</p>
                )
              ) : (
                <p className="text-sm text-[var(--color-text-secondary)]">This document has no accessible file URL.</p>
              )}
            </div>
            <div className="mt-4 flex shrink-0 flex-wrap gap-2.5">
              {selectedDocument.downloadUrl && (
                <a href={selectedDocument.downloadUrl} download className="btn-secondary inline-flex min-h-11 flex-1 items-center justify-center gap-2 font-medium">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open or download
                </a>
              )}
              <button type="button" onClick={() => setSelectedDocument(null)} className="btn-secondary min-h-11 flex-1 font-medium">Close preview</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}