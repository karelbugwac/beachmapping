export type ApplicationStatus =
  | 'draft'
  | 'pending'
  | 'under_review'
  | 'for_approval'
  | 'needs_changes'
  | 'approved'
  | 'rejected';

export type ApplicationStep = 'in_progress' | 'review' | 'approved' | 'rejected';
export type ApplicationActor = 'applicant' | 'admin';

export function getApplicationStep(status: string): ApplicationStep {
  if (status === 'pending' || status === 'under_review' || status === 'for_approval') return 'review';
  if (status === 'approved') return 'approved';
  if (status === 'rejected') return 'rejected';
  return 'in_progress';
}

export function canTransitionApplication(
  from: string,
  to: string,
  actor: ApplicationActor,
  note?: string | null
) {
  if (actor === 'applicant') {
    return (from === 'draft' || from === 'needs_changes') && to === 'pending';
  }
  if (from === 'pending' && to === 'under_review') return true;
  if (from === 'under_review' && to === 'for_approval') return true;
  if (['pending', 'under_review', 'for_approval'].includes(from) && to === 'rejected') {
    return Boolean(note?.trim());
  }
  return (
    from === 'for_approval' &&
    ['approved', 'needs_changes'].includes(to) &&
    (to === 'approved' || Boolean(note?.trim()))
  );
}

export function isCurrentApplicationVersion(current: string | null, expected: unknown) {
  return typeof expected === 'string' && current === expected;
}

const ADMIN_REVIEW_FLOW = ['pending', 'under_review', 'for_approval'] as const;

/**
 * Returns the ordered list of status steps an admin must apply to move an
 * application from `from` to `to`, or null when the move is not allowed.
 * Forward steps walk pending -> under_review -> for_approval -> approved/rejected.
 */
export function getAdminStatusPath(
  from: string,
  to: string
): Array<'under_review' | 'for_approval' | 'approved' | 'rejected'> | null {
  if (from === to) return null;
  const fromIndex = ADMIN_REVIEW_FLOW.indexOf(from as (typeof ADMIN_REVIEW_FLOW)[number]);
  if (fromIndex === -1) return null;

  const path: Array<'under_review' | 'for_approval' | 'approved' | 'rejected'> = [];
  const remainingFlow = ADMIN_REVIEW_FLOW.slice(fromIndex + 1);

  if (to === 'rejected') {
    // Rejection is allowed directly from any pre-decision status.
    return ['rejected'];
  }

  if (to === 'approved') {
    // Must reach for_approval first, then take the final decision.
    if (!remainingFlow.includes('for_approval')) return null;
    path.push(...(remainingFlow as Array<'under_review' | 'for_approval'>));
    path.push(to);
    return path;
  }

  if ((to === 'under_review' || to === 'for_approval') && remainingFlow.includes(to)) {
    path.push(...remainingFlow.slice(0, remainingFlow.indexOf(to) + 1) as Array<'under_review' | 'for_approval'>);
    return path;
  }

  return null;
}
