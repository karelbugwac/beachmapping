export type ApplicationReviewStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'needs_changes'
  | 'approved'
  | 'rejected'
  | string;

export type ApplicationNotesDisplay =
  | { kind: 'input' }
  | { kind: 'reason'; reason: string }
  | { kind: 'hidden' };

export function getApplicationNotesDisplay(
  status: ApplicationReviewStatus,
  rejectionReason?: string | null,
  statusNote?: string | null
): ApplicationNotesDisplay {
  if (status === 'pending' || status === 'under_review') {
    return { kind: 'input' };
  }
  if (status === 'for_approval') {
    return { kind: 'hidden' };
  }
  if (status === 'rejected' && rejectionReason?.trim()) {
    return { kind: 'reason', reason: rejectionReason.trim() };
  }
  if (status === 'needs_changes' && statusNote?.trim()) {
    return { kind: 'reason', reason: statusNote.trim() };
  }
  return { kind: 'hidden' };
}
