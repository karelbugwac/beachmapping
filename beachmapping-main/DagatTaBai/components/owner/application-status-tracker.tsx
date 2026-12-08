'use client';

import React from 'react';
import { Check, Clock, FileText, Shield, AlertCircle } from 'lucide-react';

export type ApplicationStatusType =
  | 'pending'
  | 'under_review'
  | 'for_approval'
  | 'approved'
  | 'rejected'
  | 'none';

interface ApplicationStatusTrackerProps {
  status: ApplicationStatusType;
  submittedAt?: string;
  statusUpdatedAt?: string;
  rejectionReason?: string;
  loading?: boolean;
}

interface StepConfig {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
}

const STEPS_CONFIG: StepConfig[] = [
  {
    id: 'pending',
    label: 'Pending',
    description: 'Application submitted, awaiting review',
    icon: <Clock className="h-4 w-4" />,
  },
  {
    id: 'under_review',
    label: 'Under Review',
    description: 'Admin is reviewing your application',
    icon: <FileText className="h-4 w-4" />,
  },
  {
    id: 'for_approval',
    label: 'For Approval',
    description: 'Waiting for final decision',
    icon: <Shield className="h-4 w-4" />,
  },
  {
    id: 'approved',
    label: 'Approved',
    description: 'Application approved successfully',
    icon: <Check className="h-4 w-4" />,
  },
  {
    id: 'rejected',
    label: 'Rejected',
    description: 'Application was not approved',
    icon: <AlertCircle className="h-4 w-4" />,
  },
];

const STATUS_ORDER: ApplicationStatusType[] = [
  'pending',
  'under_review',
  'for_approval',
  'approved',
  'rejected',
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

function getStepState(
  stepId: string,
  currentStatus: ApplicationStatusType
): 'completed' | 'current' | 'upcoming' | 'final' {
  if (currentStatus === 'none') return 'upcoming';

  const currentIndex = STATUS_ORDER.indexOf(currentStatus);
  const stepIndex = STATUS_ORDER.indexOf(stepId as ApplicationStatusType);

  if (currentStatus === 'rejected') {
    if (stepId === 'rejected') return 'final';
    if (stepIndex < currentIndex) return 'completed';
    return 'upcoming';
  }

  if (currentStatus === 'approved') {
    if (stepId === 'approved') return 'final';
    if (stepIndex < currentIndex) return 'completed';
    return 'upcoming';
  }

  if (stepIndex < currentIndex) return 'completed';
  if (stepIndex === currentIndex) return 'current';
  return 'upcoming';
}

export function ApplicationStatusTracker({
  status,
  submittedAt,
  statusUpdatedAt,
  rejectionReason,
  loading = false,
}: ApplicationStatusTrackerProps) {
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

  const isFinal = status === 'approved' || status === 'rejected';
  const currentStep = STEPS_CONFIG.find((s) => s.id === status);

  return (
    <div className="space-y-6">
      {/* Header */}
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

      {/* Desktop/Tablet: Horizontal Stepper */}
      <div className="hidden md:block">
        <div className="flex items-start justify-between gap-2">
          {STEPS_CONFIG.map((step, index) => {
            const stepState = getStepState(step.id, status);
            const isCompleted = stepState === 'completed';
            const isCurrent = stepState === 'current';
            const isFinalState = stepState === 'final';
            const isUpcoming = stepState === 'upcoming';

            const isSuccess = isFinalState && status === 'approved';
            const isError = isFinalState && status === 'rejected';

            return (
              <div key={step.id} className="flex-1 flex flex-col items-center relative">
                {/* Connecting line */}
                {index > 0 && (
                  <div
                    className={`absolute top-5 left-0 right-1/2 h-0.5 -translate-y-1/2 ${
                      isCompleted || isCurrent || isFinalState
                        ? 'bg-[var(--color-success)]'
                        : 'bg-[var(--color-border)]'
                    }`}
                  />
                )}
                {index < STEPS_CONFIG.length - 1 && (
                  <div
                    className={`absolute top-5 left-1/2 right-0 h-0.5 -translate-y-1/2 ${
                      isCompleted || isCurrent || isFinalState
                        ? 'bg-[var(--color-success)]'
                        : 'bg-[var(--color-border)]'
                    }`}
                  />
                )}

                {/* Step circle */}
                <div
                  className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all ${
                    isCompleted || isCurrent || isFinalState
                      ? isSuccess
                        ? 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                        : isError
                        ? 'border-[var(--color-danger)] bg-[var(--color-danger)] text-white'
                        : 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
                  } ${isCurrent ? 'ring-4 ring-[var(--color-success)]/20' : ''}`}
                >
                  {isCompleted || isFinalState ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    step.icon
                  )}
                </div>

                {/* Step label */}
                <div className="mt-3 text-center">
                  <p
                    className={`text-sm font-semibold ${
                      isCompleted || isCurrent || isFinalState
                        ? 'text-[var(--color-title)]'
                        : 'text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {step.label}
                  </p>
                  {isCurrent && step.description && (
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)] max-w-[120px]">
                      {step.description}
                    </p>
                  )}
                  {statusUpdatedAt && (isCompleted || isFinalState) && (
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                      {formatDate(statusUpdatedAt)}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile: Vertical Timeline */}
      <div className="md:hidden space-y-4">
        {STEPS_CONFIG.map((step, index) => {
          const stepState = getStepState(step.id, status);
          const isCompleted = stepState === 'completed';
          const isCurrent = stepState === 'current';
          const isFinalState = stepState === 'final';
          const isUpcoming = stepState === 'upcoming';

          const isSuccess = isFinalState && status === 'approved';
          const isError = isFinalState && status === 'rejected';

          return (
            <div key={step.id} className="flex gap-4">
              {/* Timeline line */}
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-all ${
                    isCompleted || isCurrent || isFinalState
                      ? isSuccess
                        ? 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                        : isError
                        ? 'border-[var(--color-danger)] bg-[var(--color-danger)] text-white'
                        : 'border-[var(--color-success)] bg-[var(--color-success)] text-white'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
                  } ${isCurrent ? 'ring-4 ring-[var(--color-success)]/20' : ''}`}
                >
                  {isCompleted || isFinalState ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    step.icon
                  )}
                </div>
                {index < STEPS_CONFIG.length - 1 && (
                  <div
                    className={`w-0.5 flex-1 min-h-[40px] ${
                      isCompleted || isCurrent || isFinalState
                        ? 'bg-[var(--color-success)]'
                        : 'bg-[var(--color-border)]'
                    }`}
                  />
                )}
              </div>

              {/* Step content */}
              <div className="flex-1 pb-6">
                <p
                  className={`text-sm font-semibold ${
                    isCompleted || isCurrent || isFinalState
                      ? 'text-[var(--color-title)]'
                      : 'text-[var(--color-text-secondary)]'
                  }`}
                >
                  {step.label}
                </p>
                {isCurrent && step.description && (
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {step.description}
                  </p>
                )}
                {statusUpdatedAt && (isCompleted || isFinalState) && (
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                    {formatDate(statusUpdatedAt)}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Status message */}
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
