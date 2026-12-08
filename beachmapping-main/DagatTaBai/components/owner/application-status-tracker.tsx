'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock, FileText, Shield } from 'lucide-react';

export type ApplicationStatusType =
  | 'pending'
  | 'under_review'
  | 'for_approval'
  | 'approved'
  | 'rejected'
  | 'needs_changes'
  | 'none';

interface ApplicationStatusTrackerProps {
  status: ApplicationStatusType;
  submittedAt?: string;
  statusUpdatedAt?: string;
  rejectionReason?: string;
  applicationId?: string;
  loading?: boolean;
}

interface StepConfig {
  id: 'pending' | 'under_review' | 'for_approval';
  label: string;
  description: string;
  icon: React.ReactNode;
  historyStatus: string;
}

const BASE_STEPS: StepConfig[] = [
  {
    id: 'pending',
    label: 'Pending',
    description: 'The application has not been reviewed yet',
    icon: <Clock className="h-4 w-4" />,
    historyStatus: 'pending',
  },
  {
    id: 'under_review',
    label: 'Under Review',
    description: 'The admin is checking the documents',
    icon: <FileText className="h-4 w-4" />,
    historyStatus: 'under_review',
  },
  {
    id: 'for_approval',
    label: 'For Approval',
    description: 'Waiting for the final decision',
    icon: <Shield className="h-4 w-4" />,
    historyStatus: 'for_approval',
  },
];

function formatDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getCurrentStepIndex(status: ApplicationStatusType): number {
  switch (status) {
    case 'pending': return 0;
    case 'under_review': return 1;
    case 'for_approval':
    case 'needs_changes': return 2;
    default: return 3;
  }
}

function getDecisionInfo(status: ApplicationStatusType): {
  label: string;
  description: string;
  tone: 'success' | 'danger' | 'neutral';
} {
  if (status === 'approved') {
    return { label: 'Approved', description: 'Application approved successfully', tone: 'success' };
  }
  if (status === 'rejected') {
    return { label: 'Rejected', description: 'Application was not approved', tone: 'danger' };
  }
  return { label: 'Decision', description: 'Waiting for the final decision', tone: 'neutral' };
}

export function ApplicationStatusTracker({
  status,
  submittedAt,
  statusUpdatedAt,
  rejectionReason,
  applicationId,
  loading = false,
}: ApplicationStatusTrackerProps) {
  const [stepTimes, setStepTimes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!applicationId) return;
    let cancelled = false;
    fetch(`/api/applications/status/history?applicationId=${encodeURIComponent(applicationId)}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.history)) return;
        const times: Record<string, string> = {};
        for (const row of data.history as Array<{ tostatus?: string; createdat?: string }>) {
          if (row.tostatus && row.createdat && !times[row.tostatus]) {
            times[row.tostatus] = row.createdat;
          }
        }
        setStepTimes(times);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [applicationId]);

  const timestamps = useMemo(() => {
    const resolved: Record<string, string | undefined> = {};
    for (const step of BASE_STEPS) {
      resolved[step.id] = stepTimes[step.historyStatus] || (step.id === 'pending' ? submittedAt : undefined);
    }
    resolved.decision = stepTimes[status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : ''] || statusUpdatedAt;
    return resolved;
  }, [stepTimes, submittedAt, statusUpdatedAt, status]);

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading application status">
        <div className="skeleton h-6 w-48" />
        <div className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-center gap-4">
              <div className="skeleton h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-32" />
                <div className="skeleton h-3 w-48" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (status === 'none') {
    return null;
  }

  const currentIndex = getCurrentStepIndex(status);
  const isFinal = status === 'approved' || status === 'rejected';
  const needsChanges = status === 'needs_changes';
  const decision = getDecisionInfo(status);

  const baseStepState = (index: number): 'completed' | 'current' | 'upcoming' => {
    if (needsChanges) return index <= currentIndex ? 'completed' : 'upcoming';
    if (index < currentIndex) return 'completed';
    if (index === currentIndex) return 'current';
    return 'upcoming';
  };

  const circleClass = (state: 'completed' | 'current' | 'upcoming' | 'final', tone?: 'success' | 'danger' | 'neutral') => {
    if (state === 'upcoming') {
      return 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]';
    }
    if (tone === 'danger') {
      return 'border-[var(--color-danger)] bg-[var(--color-danger)] text-white';
    }
    if (tone === 'neutral') {
      return 'border-[var(--color-text-secondary)] bg-[var(--color-text-secondary)] text-white';
    }
    return 'border-[var(--color-success)] bg-[var(--color-success)] text-white';
  };

  const connectorFilled = (index: number) => {
    if (needsChanges) return index < BASE_STEPS.length;
    if (isFinal) return true;
    return index < currentIndex;
  };

  const renderStepLabel = (label: string, state: string, description?: string, time?: string) => (
    <div className="mt-3 text-center">
      <p className={`text-sm font-semibold ${state === 'upcoming' ? 'text-[var(--color-text-secondary)]' : 'text-[var(--color-title)]'}`}>
        {label}
      </p>
      {state === 'current' && description && (
        <p className="mt-1 text-xs text-[var(--color-text-secondary)] max-w-[120px]">{description}</p>
      )}
      {time && state !== 'upcoming' && state !== 'current' && (
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{formatDate(time)}</p>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="ui-card-title text-[var(--color-title)]">
          Your Beach Owner Application
        </h3>
        {submittedAt && (
          <p className="ui-card-body text-[var(--color-text-secondary)]">
            Submitted on {formatDate(submittedAt)}
          </p>
        )}
      </div>

      <div className="hidden md:block">
        <div className="flex items-start">
          {BASE_STEPS.map((step, index) => {
            const state = baseStepState(index);
            const time = timestamps[step.id];
            return (
              <div key={step.id} className="flex-1 flex flex-col items-center relative">
                {index > 0 && (
                  <div
                    className={`absolute top-5 right-1/2 left-0 h-0.5 -translate-y-1/2 ${connectorFilled(index - 1) ? 'bg-[var(--color-success)]' : 'bg-[var(--color-border)]'}`}
                  />
                )}
                {index < BASE_STEPS.length - 1 && (
                  <div
                    className={`absolute top-5 left-1/2 right-0 h-0.5 -translate-y-1/2 ${connectorFilled(index) ? 'bg-[var(--color-success)]' : 'bg-[var(--color-border)]'}`}
                  />
                )}
                <div
                  className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all ${circleClass(state)} ${state === 'current' ? 'ring-4 ring-[var(--color-success)]/20' : ''}`}
                >
                  {state === 'completed' ? <Check className="h-5 w-5" /> : step.icon}
                </div>
                {renderStepLabel(step.label, state, state === 'current' ? step.description : undefined, time)}
              </div>
            );
          })}

          <div className="flex-1 flex flex-col items-center relative">
            <div
              className={`absolute top-5 right-0 left-1/2 h-0.5 -translate-y-1/2 ${connectorFilled(BASE_STEPS.length - 1) ? 'bg-[var(--color-success)]' : 'bg-[var(--color-border)]'}`}
            />
            <div
              className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all ${
                isFinal
                  ? decision.tone === 'danger'
                    ? 'border-[var(--color-danger)] bg-[var(--color-danger)] text-white'
                    : 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
              } ${!isFinal && !needsChanges ? 'ring-4 ring-[var(--color-text-secondary)]/15' : ''}`}
            >
              {isFinal ? <Check className="h-5 w-5" /> : <Shield className="h-4 w-4" />}
            </div>
            {renderStepLabel(
              decision.label,
              isFinal ? 'final' : 'upcoming',
              !isFinal ? decision.description : undefined,
              timestamps.decision
            )}
          </div>
        </div>
      </div>

      <div className="md:hidden space-y-4">
        {BASE_STEPS.map((step, index) => {
          const state = baseStepState(index);
          const time = timestamps[step.id];
          return (
            <div key={step.id} className="flex gap-4">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all ${circleClass(state)} ${state === 'current' ? 'ring-4 ring-[var(--color-success)]/20' : ''}`}
                >
                  {state === 'completed' ? <Check className="h-5 w-5" /> : step.icon}
                </div>
                {index < BASE_STEPS.length - 1 && (
                  <div className={`w-0.5 flex-1 min-h-[40px] ${connectorFilled(index) ? 'bg-[var(--color-success)]' : 'bg-[var(--color-border)]'}`} />
                )}
              </div>
              <div className="flex-1 pb-6">
                <p className={`text-sm font-semibold ${state === 'upcoming' ? 'text-[var(--color-text-secondary)]' : 'text-[var(--color-title)]'}`}>
                  {step.label}
                </p>
                {state === 'current' && (
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{step.description}</p>
                )}
                {time && state !== 'upcoming' && state !== 'current' && (
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{formatDate(time)}</p>
                )}
              </div>
            </div>
          );
        })}

        <div className="flex gap-4">
          <div className="flex flex-col items-center">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all ${
                isFinal
                  ? decision.tone === 'danger'
                    ? 'border-[var(--color-danger)] bg-[var(--color-danger)] text-white'
                    : 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
              }`}
            >
              {isFinal ? <Check className="h-5 w-5" /> : <Shield className="h-4 w-4" />}
            </div>
          </div>
          <div className="flex-1">
            <p className={`text-sm font-semibold ${isFinal ? 'text-[var(--color-title)]' : 'text-[var(--color-text-secondary)]'}`}>
              {decision.label}
            </p>
            {!isFinal && (
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{decision.description}</p>
            )}
            {timestamps.decision && isFinal && (
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{formatDate(timestamps.decision)}</p>
            )}
          </div>
        </div>
      </div>

      {needsChanges && (
        <div className="rounded-lg border border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] p-4">
          <p className="text-sm font-medium text-[var(--color-warning)]">
            Your application needs changes. Please check your email and resubmit the requested documents.
          </p>
        </div>
      )}
      {isFinal && (
        <div
          className={`rounded-lg p-4 ${
            status === 'approved'
              ? 'bg-[var(--color-success-bg)] border border-[var(--color-success-border)]'
              : 'bg-[var(--color-danger-bg)] border border-[var(--color-danger-border)]'
          }`}
        >
          <p
            className={`text-sm font-medium ${
              status === 'approved'
                ? 'text-[var(--color-success)]'
                : 'text-[var(--color-danger)]'
            }`}
          >
            {status === 'approved'
              ? 'Your application has been approved! Check your email for the details.'
              : 'Your application was not approved. Check your email to see the reason.'}
          </p>
          {status === 'rejected' && rejectionReason && (
            <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
              Reason: {rejectionReason}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
