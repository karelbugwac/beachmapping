// Shared application status constants for frontend and backend
// Used by admin UI, homepage tracker, and API validation

export const APPLICATION_STATUSES = [
  'pending',
  'under_review',
  'for_approval',
  'approved',
  'rejected',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending: 'Pending',
  under_review: 'Under Review',
  for_approval: 'For Approval',
  approved: 'Approved',
  rejected: 'Rejected',
};

export const APPLICATION_STATUS_DESCRIPTIONS: Record<ApplicationStatus, string> = {
  pending: 'Not yet reviewed',
  under_review: 'Admin is checking the documents',
  for_approval: 'Waiting for the final decision',
  approved: 'Applicant gets an email and owner access',
  rejected: 'Applicant gets an email with the reason',
};

export const APPLICATION_STATUS_COLORS: Record<ApplicationStatus, 'warning' | 'info' | 'purple' | 'success' | 'danger'> = {
  pending: 'warning',
  under_review: 'info',
  for_approval: 'purple',
  approved: 'success',
  rejected: 'danger',
};

export const APPLICATION_STATUS_DOT_CLASSES: Record<ApplicationStatus, string> = {
  pending: 'bg-[var(--color-warning)]',
  under_review: 'bg-[var(--color-info)]',
  for_approval: 'bg-[var(--color-purple)]',
  approved: 'bg-[var(--color-success)]',
  rejected: 'bg-[var(--color-danger)]',
};

export const APPLICATION_STATUS_BADGE_CLASSES: Record<ApplicationStatus, string> = {
  pending: 'border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]',
  under_review: 'border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info)]',
  for_approval: 'border-[var(--color-purple-border)] bg-[var(--color-purple-bg)] text-[var(--color-purple)]',
  approved: 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]',
  rejected: 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
};

export function isValidApplicationStatus(status: string): status is ApplicationStatus {
  return APPLICATION_STATUSES.includes(status as ApplicationStatus);
}

export function getApplicationStatusLabel(status: ApplicationStatus): string {
  return APPLICATION_STATUS_LABELS[status];
}

export function getApplicationStatusDescription(status: ApplicationStatus): string {
  return APPLICATION_STATUS_DESCRIPTIONS[status];
}
