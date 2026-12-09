'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, RotateCcw, XCircle } from 'lucide-react';

interface ApplicationStatus {
  id: string;
  applicantfullname: string;
  businessname: string;
  beachname: string;
  status: string;
  statusnote: string | null;
  statusupdatedat: string;
  rejectionreason: string | null;
  createdat: string;
}

interface StatusHistoryItem {
  id: string;
  fromstatus: string | null;
  tostatus: string;
  note: string | null;
  createdat: string;
}

const steps = [
  { status: 'pending', label: 'Pending' },
  { status: 'under_review', label: 'Under Review' },
  { status: 'for_approval', label: 'For Approval' },
  { status: 'approved', label: 'Approved' },
];

export default function ApplicationStatusPage() {
  const [application, setApplication] = useState<ApplicationStatus | null>(null);
  const [history, setHistory] = useState<StatusHistoryItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');

  const loadApplication = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/applications/status', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load your application status.');
      setApplication(data.application || null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load your application status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadApplication);
  }, [loadApplication]);

  const loadHistory = async () => {
    if (!application || history !== null) return;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const response = await fetch(
        `/api/applications/status/history?applicationId=${encodeURIComponent(application.id)}`,
        { cache: 'no-store' }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load application history.');
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch (loadError) {
      setHistoryError(loadError instanceof Error ? loadError.message : 'Could not load application history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const currentStep = application?.status === 'approved'
    ? 3
    : application?.status === 'for_approval'
      ? 2
      : application?.status === 'under_review'
        ? 1
        : application?.status === 'pending'
          ? 0
          : -1;
  const isRejected = application?.status === 'rejected';
  const isNeedsChanges = application?.status === 'needs_changes';
  return (
    <main className="min-h-screen bg-[var(--color-bg)] px-7 sm:px-8 py-12 text-[var(--color-text)]">
      <div className="mx-auto max-w-3xl space-y-8">
        <div>
          <h1 className="ui-section-title">My application</h1>
          <p className="ui-card-body text-[var(--color-text-secondary)]">Track your beach owner application.</p>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-12 text-[var(--color-text-secondary)]" role="status">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Loading your application...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-[length:var(--font-card-body)] text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200" role="alert">
            <p>{error}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {error.includes('sign in') && (
                <Link href="/login" className="btn-primary rounded-full">
                  Sign in
                </Link>
              )}
              <button type="button" onClick={() => void loadApplication()} className="btn-secondary rounded-full">
                Try again
              </button>
            </div>
          </div>
        ) : !application ? (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6">
            <h2 className="ui-card-title">No submitted application yet</h2>
            <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">
              Start your application to become a beach owner.
            </p>
            <Link href="/apply" className="btn-primary mt-4 rounded-full">
              Apply as Beach Owner
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <p className="ui-card-title">{application.beachname || application.businessname}</p>
              <p className="ui-card-body text-[var(--color-text-secondary)]">{application.businessname}</p>
            </div>

            {isRejected ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 dark:border-rose-900 dark:bg-rose-950/30" role="status">
                <div className="flex items-center gap-2 font-semibold text-rose-800 dark:text-rose-200">
                  <XCircle className="h-5 w-5" aria-hidden="true" />
                  Application not approved
                </div>
                <p className="mt-2 whitespace-pre-wrap text-[length:var(--font-card-body)] text-rose-900 dark:text-rose-100">
                  {application.rejectionreason || application.statusnote || 'Your application was not approved.'}
                </p>
                <Link href="/apply" className="btn-primary mt-4 rounded-full">
                  Apply again
                </Link>
              </div>
            ) : (
              <>
                <ol aria-label="Application progress" className="relative flex items-start justify-between">
                  {steps.map((step, index) => {
                    const complete = index <= currentStep;
                    const current = index === currentStep;
                    const isFirst = index === 0;
                    const isLast = index === steps.length - 1;
                    return (
                      <li key={step.status} className="relative flex flex-1 flex-col items-center px-1 sm:px-2 text-center">
                        {!isFirst && (
                          <div
                            aria-hidden="true"
                            className={`absolute top-5 left-0 right-[calc(50%+1.25rem)] h-0.5 -translate-y-1/2 ${
                              index <= currentStep
                                ? 'bg-[var(--field-focus)]'
                                : 'bg-[var(--color-border)]'
                            }`}
                          />
                        )}
                        {!isLast && (
                          <div
                            aria-hidden="true"
                            className={`absolute top-5 left-[calc(50%+1.25rem)] right-0 h-0.5 -translate-y-1/2 ${
                              index < currentStep
                                ? 'bg-[var(--field-focus)]'
                                : 'bg-[var(--color-border)]'
                            }`}
                          />
                        )}
                        <div className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full ${
                          complete
                            ? 'bg-[var(--field-focus)] text-white'
                            : 'bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)]'
                        }`} aria-current={current ? 'step' : undefined}>
                          <span className="text-[length:var(--font-label)] font-semibold">
                            {index + 1}
                          </span>
                        </div>
                        <span className={`mt-2 text-[length:var(--font-label)] font-semibold ${current ? 'text-[var(--color-title)]' : 'text-[var(--color-text-secondary)]'}`}>
                          {step.label}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {isNeedsChanges && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-[length:var(--font-card-body)] text-amber-950 dark:border-[var(--color-border)] dark:bg-[var(--color-surface)] dark:text-amber-200">
                    <p className="font-semibold">Changes requested</p>
                    <p className="mt-1 whitespace-pre-wrap">{application.statusnote}</p>
                    <Link
                      href={`/apply?applicationId=${encodeURIComponent(application.id)}`}
                      className="btn-primary mt-4 rounded-full gap-2"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Continue application
                    </Link>
                  </div>
                )}
                {!isNeedsChanges && application.statusnote && (
                  <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-[length:var(--font-card-body)]">
                    <p className="font-semibold text-[var(--color-title)]">Message from the review team</p>
                    <p className="mt-1 whitespace-pre-wrap text-[var(--color-text-secondary)]">{application.statusnote}</p>
                  </div>
                )}
              </>
            )}

            <div className="pt-5 text-center">
              <button
                type="button"
                onClick={() => {
                  if (history === null) void loadHistory();
                  else setHistory(null);
                }}
                aria-expanded={history !== null || historyLoading}
                className="btn-secondary rounded-full"
              >
                {history !== null || historyLoading ? 'Hide application history' : 'View application history'}
              </button>
              {(history !== null || historyLoading || historyError) && (
                <div className="mt-4 space-y-3 text-center">
                  {historyLoading && <p className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]" role="status">Loading history...</p>}
                  {historyError && <p className="text-[length:var(--font-feedback)] text-rose-700 dark:text-rose-300" role="alert">{historyError}</p>}
                  {history?.map((item) => (
                    <div key={item.id} className="border-l-2 border-[var(--field-focus)] pl-4 text-[length:var(--font-card-body)]">
                      <p className="font-semibold capitalize text-[var(--color-title)]">{item.tostatus.replaceAll('_', ' ')}</p>
                      {item.note && <p className="whitespace-pre-wrap text-[var(--color-text-secondary)]">{item.note}</p>}
                      <time className="text-[length:var(--font-label)] text-[var(--color-text-secondary)]" dateTime={item.createdat}>
                        {new Date(item.createdat).toLocaleString()}
                      </time>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
