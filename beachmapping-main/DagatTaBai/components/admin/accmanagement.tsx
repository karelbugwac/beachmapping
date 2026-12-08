'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Clock,
  CalendarDays,
  Eye,
  Loader2,
  Mail,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { SAFE_TEXT_MESSAGES, validateAdminSearch, validateSafeText } from '@/lib/validation/safe-text';
import type { AccountStatus } from '@/lib/utils/account-status';
import { ADMIN_MESSAGES, SUSPENSION_REASON_TYPES } from '@/lib/validation/admin-messages';
import { validateSuspensionEndDate } from '@/lib/validation/suspension-date';
import { notifyRealtimeSync, useRealtimeSync } from '@/lib/realtime-sync';

type AccountRole = string;
type AccountListRole = 'users' | 'beach_owner' | 'deletion_requests' | 'deleted';
type StatusFilter = 'all' | AccountStatus;

interface AccountRow {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  accountstatus: AccountStatus;
  statusreason: string | null;
  statusreasontype: string | null;
  suspendeduntil: string | null;
  statuschangedby: string | null;
  status_changed_by_name: string | null;
  statuschangedat: string | null;
  pinresetrequired: boolean;
  joined: string;
  beach_names: string[];
  deletedat: string | null;
  purgeafter: string | null;
  deletedby: string | null;
  deleted_by_name: string | null;
  deletereason: string | null;
  deletesource: 'admin' | 'user_request' | null;
  days_until_purge: number | null;
  deletionrequeststatus: 'pending' | null;
  deletionrequestedat: string | null;
  deletionscheduledfor: string | null;
  deletionrequestreason: string | null;
  days_until_scheduled_deletion: number | null;
}

interface AccountListResponse {
  accounts: AccountRow[];
  counts: Record<StatusFilter, number>;
  roleCounts: Record<AccountListRole, number>;
  page: number;
  pageSize: number;
  total: number;
  currentAdminId: string;
}

interface AccountDetails {
  account: AccountRow;
  changedby: { fullname: string | null; email: string | null } | null;
  history: Array<{
    id: string;
    action: string;
    fromstatus: string | null;
    tostatus: string | null;
    reason: string | null;
    reasontype: string | null;
    createdat: string;
    adminid: string | null;
  }>;
}

const statusLabels: Record<AccountStatus, string> = {
  active: 'Active',
  under_review: 'Under review',
  suspended: 'Disabled',
};

const safeStatusErrors = new Set([
  ADMIN_MESSAGES.notAllowed,
  ADMIN_MESSAGES.staleChange,
  ADMIN_MESSAGES.rateLimited,
  ADMIN_MESSAGES.serverError,
  ADMIN_MESSAGES.reasonTypeRequired,
  ADMIN_MESSAGES.reasonTooShort,
  ADMIN_MESSAGES.reasonTooLong,
  ADMIN_MESSAGES.suspensionReasonInvalid,
  ADMIN_MESSAGES.reasonTooManyLines,
  ADMIN_MESSAGES.suspensionDateInvalid,
  'Account not found.',
  'Invalid account status action.',
  'Invalid account status transition.',
  'The status was changed, but the account holder could not be notified. Refresh before retrying.',
]);

function statusStyle(status: AccountStatus) {
  if (status === 'active') return 'bg-[var(--color-success-bg)] text-[var(--color-success)]';
  if (status === 'under_review') return 'bg-brand-sun-50 text-brand-navy-700 dark:bg-brand-navy-900/50 dark:text-brand-sun-300';
  return 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]';
}

function formatDate(value: string | null | undefined) {
  if (!value) return 'Until further notice';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleDateString();
}

function formatRole(role: string) {
  return role.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateInputValue(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function dateFromInput(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addLocalDays(date: Date, days: number) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + days);
  return result;
}

function localDayOffset(value: string) {
  const date = dateFromInput(value);
  const today = new Date();
  return Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000
  );
}

function formatLongDate(value: string) {
  return dateFromInput(value).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DialogFrame({
  children,
  onClose,
  initialFocus,
  labelledBy,
  lockBodyScroll = false,
  returnFocusRef,
  bottomSheet = false,
  closeOnBackdrop = false,
  structured = false,
  size = 'standard',
}: {
  children: React.ReactNode;
  onClose: () => void;
  initialFocus?: React.RefObject<HTMLElement | null>;
  labelledBy: string;
  lockBodyScroll?: boolean;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  bottomSheet?: boolean;
  closeOnBackdrop?: boolean;
  structured?: boolean;
  size?: 'standard' | 'wide';
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const returnFocus = returnFocusRef?.current;
    const previousOverflow = document.body.style.overflow;
    if (lockBodyScroll) document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => {
      (initialFocus?.current || dialogRef.current?.querySelector<HTMLElement>('button, input, select, textarea'))?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      if (lockBodyScroll) document.body.style.overflow = previousOverflow;
      (returnFocus || previous)?.focus();
    };
  }, [initialFocus, lockBodyScroll, returnFocusRef]);

  return (
    <div
      style={{ backgroundColor: 'color-mix(in srgb, var(--color-title) 55%, transparent)' }}
      className={`fixed inset-0 z-[120] flex backdrop-blur-sm ${
        bottomSheet ? 'items-end p-0 sm:items-center sm:p-4' : 'items-center justify-center p-4'
      }`}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`ui-modal min-w-0 w-full max-w-[calc(100vw-2rem)] overflow-x-hidden shadow-2xl ${
          structured
            ? 'flex max-h-[92dvh] flex-col overflow-y-hidden p-0 sm:max-h-[calc(100dvh-2rem)]'
            : 'max-h-[90dvh] overflow-y-auto p-5 sm:p-6'
        } ${
          bottomSheet
            ? `${size === 'wide' ? 'max-w-[600px]' : structured ? 'max-w-[520px]' : 'max-w-md'} rounded-t-[var(--radius-lg)] sm:rounded-[var(--radius-lg)] ${structured ? 'h-[min(92dvh,768px)] sm:h-auto' : ''}`
            : `${size === 'wide' ? 'max-w-[600px]' : structured ? 'max-w-[520px]' : 'max-w-md'} rounded-[var(--radius-lg)]`
        }`}
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const items = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]');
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
        }}
      >
        {children}
      </div>
    </div>
  );
}

function AccountDialogHeader({
  title,
  titleId,
  description,
  onClose,
}: {
  title: React.ReactNode;
  titleId: string;
  description?: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <header className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
      <div className="min-w-0">
        <h2 id={titleId} className="ui-modal-title text-[length:var(--font-h1)]">{title}</h2>
        {description && <p className="mt-1 break-words ui-modal-body text-[var(--color-text-secondary)]">{description}</p>}
      </div>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </header>
  );
}

function AccountUserBlock({
  account,
  children,
  compact = false,
}: {
  account: AccountRow;
  children?: React.ReactNode;
  compact?: boolean;
}) {
  const initials = account.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
      <span aria-hidden="true" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-bg)] text-sm font-medium text-[var(--field-focus)]">
        {initials}
      </span>
      {!compact && <div className="min-w-0 flex-1">
        <p className="truncate ui-card-title" title={account.name}>{account.name}</p>
        <p className="break-all ui-card-body text-[var(--color-text-secondary)]">{account.email}</p>
      </div>}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs font-normal text-[var(--color-title)]">
          {formatRole(account.role)}
        </span>
        {children}
      </div>
    </div>
  );
}

function AccountDialogFooter({ children }: { children: React.ReactNode }) {
  return (
    <footer className="mt-auto flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] [&_button]:!normal-case [&_button]:!font-medium [&_button]:!tracking-normal sm:px-6">
      {children}
    </footer>
  );
}

export function AdminAccountManagement() {
  const [search, setSearch] = useState('');
  const [searchError, setSearchError] = useState('');
  const [roleTab, setRoleTab] = useState<AccountListRole>('users');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AccountListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [statusAccount, setStatusAccount] = useState<AccountRow | null>(null);
  const [targetStatus, setTargetStatus] = useState<AccountStatus>('suspended');
  const [editingSuspensionReason, setEditingSuspensionReason] = useState(false);
  const [reasonType, setReasonType] = useState('');
  const [reasonTypeError, setReasonTypeError] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [suspendDate, setSuspendDate] = useState('');
  const [suspendDateMin, setSuspendDateMin] = useState('');
  const [suspendDateMax, setSuspendDateMax] = useState('');
  const [suspendDateError, setSuspendDateError] = useState('');
  const [suspendDuration, setSuspendDuration] = useState<'1' | '3' | '7' | '30' | 'indefinite' | null>('7');
  const [weekStart, setWeekStart] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [showDiscardConfirmation, setShowDiscardConfirmation] = useState(false);
  const [internalNote, setInternalNote] = useState('');
  const [modalError, setModalError] = useState('');
  const [modalSuccess, setModalSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [details, setDetails] = useState<AccountDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [resetAccount, setResetAccount] = useState<AccountRow | null>(null);
  const [resetAction, setResetAction] = useState<'reset_password' | 'reset_pin'>('reset_password');
  const [notice, setNotice] = useState('');
  const [createAccountOpen, setCreateAccountOpen] = useState(false);
  const [createAccountName, setCreateAccountName] = useState('');
  const [createAccountEmail, setCreateAccountEmail] = useState('');
  const [createAccountRole, setCreateAccountRole] = useState<'user' | 'beach_owner'>('user');
  const [createAccountError, setCreateAccountError] = useState('');
  const [createAccountSuccess, setCreateAccountSuccess] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AccountRow | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteReasonError, setDeleteReasonError] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<AccountRow | null>(null);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<AccountRow | null>(null);
  const [permanentDeleteConfirm, setPermanentDeleteConfirm] = useState('');
  const [cancelRequestTarget, setCancelRequestTarget] = useState<AccountRow | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const reasonTypeRef = useRef<HTMLSelectElement>(null);
  const discardDialogRef = useRef<HTMLDivElement>(null);
  const calendarTriggerRef = useRef<HTMLButtonElement>(null);
  const actionButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const statusReturnFocusRef = useRef<HTMLElement | null>(null);
  const detailsReturnFocusRef = useRef<HTMLElement | null>(null);
  const resetReturnFocusRef = useRef<HTMLElement | null>(null);
  const statusInitialDraftRef = useRef({ reason: '', reasonType: '', date: '', note: '' });

  const searchValidation = validateAdminSearch(search);
  const searchValue = searchValidation.ok ? searchValidation.value : '';
  const reasonValidation = validateSafeText(
    targetStatus === 'suspended' ? reason : internalNote,
    {
      min: targetStatus === 'suspended' ? 10 : 0,
      max: 500,
      maxLines: 5,
      invalidMessage: targetStatus === 'suspended' ? ADMIN_MESSAGES.suspensionReasonInvalid : undefined,
      tooShortMessage: ADMIN_MESSAGES.reasonTooShort,
      tooLongMessage: ADMIN_MESSAGES.reasonTooLong,
      tooManyLinesMessage: ADMIN_MESSAGES.reasonTooManyLines,
    }
  );

  useEffect(() => {
    if (showDiscardConfirmation) {
      discardDialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }
  }, [showDiscardConfirmation]);

  useRealtimeSync(() => {
    setReloadToken((current) => current + 1);
  }, { debounceMs: 500 });

  useEffect(() => {
    if (!searchValidation.ok) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setLoadError('');
      const params = new URLSearchParams({
        role: roleTab,
        status: statusFilter,
        q: searchValue,
        page: String(page),
        pageSize: '10',
      });
      try {
        const response = await fetch(`/api/admin/users/manage?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load accounts.');
        setResult(data);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setLoadError(error instanceof Error ? error.message : 'Could not load accounts.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [roleTab, statusFilter, page, searchValidation.ok, searchValue, reloadToken]);

  const updateSearch = (input: string) => {
    setSearch(input);
    setPage(1);
    setSearchError(validateAdminSearch(input).ok ? '' : SAFE_TEXT_MESSAGES.invalid);
  };

  const openStatus = (account: AccountRow, next: AccountStatus, trigger?: HTMLElement) => {
    statusReturnFocusRef.current = trigger || actionButtonRefs.current.get(account.id) || null;
    const editReason = next === 'suspended' && account.accountstatus === 'suspended';
    const initialReason = editReason ? account.statusreason || '' : '';
    const initialReasonType = editReason ? account.statusreasontype || '' : '';
    const tomorrow = addLocalDays(new Date(), 1);
    const initialDate = editReason && account.suspendeduntil
      ? account.suspendeduntil.slice(0, 10)
      : next === 'suspended' && !editReason ? dateInputValue(addLocalDays(new Date(), 7)) : '';
    setStatusAccount(account);
    setTargetStatus(next);
    setEditingSuspensionReason(editReason);
    setReason(initialReason);
    setInternalNote('');
    setReasonType(initialReasonType);
    setReasonTypeError('');
    setSuspendDate(initialDate);
    setSuspendDateError('');
    const dayOffset = initialDate ? localDayOffset(initialDate) : null;
    setSuspendDuration(!initialDate ? editReason ? 'indefinite' : '7' : [1, 3, 7, 30].includes(dayOffset || -1) ? String(dayOffset) as '1' | '3' | '7' | '30' : null);
    setWeekStart(dateInputValue(tomorrow));
    setCalendarMonth(initialDate ? dateFromInput(initialDate) : tomorrow);
    setCalendarOpen(false);
    setShowDiscardConfirmation(false);
    statusInitialDraftRef.current = { reason: initialReason, reasonType: initialReasonType, date: initialDate, note: '' };
    setSuspendDateMin(dateInputValue(tomorrow));
    const oneYearAhead = new Date();
    oneYearAhead.setFullYear(oneYearAhead.getFullYear() + 1);
    setSuspendDateMax(dateInputValue(oneYearAhead));
    setModalError('');
    setModalSuccess('');
    setReasonError('');
    setOpenMenuId(null);
  };

  const closeStatus = () => {
    if (submitting) return;
    const initial = statusInitialDraftRef.current;
    if (showDiscardConfirmation) {
      setShowDiscardConfirmation(false);
      return;
    }
    const reasonChanged = targetStatus === 'suspended' && reason !== initial.reason && Boolean(reason.trim());
    const noteChanged = targetStatus !== 'suspended' && internalNote !== initial.note && Boolean(internalNote.trim());
    if (!modalSuccess && (reasonChanged || noteChanged)) {
      setShowDiscardConfirmation(true);
      return;
    }
    setStatusAccount(null);
    setCalendarOpen(false);
    setModalError('');
    setModalSuccess('');
  };

  const discardStatusChanges = () => {
    if (submitting) return;
    setShowDiscardConfirmation(false);
    setStatusAccount(null);
    setCalendarOpen(false);
    setModalError('');
    setModalSuccess('');
  };

  const selectSuspensionDate = (value: string) => {
    setSuspendDate(value);
    setSuspendDateError('');
    setSuspendDuration(null);
    setCalendarOpen(false);
    const tomorrow = addLocalDays(new Date(), 1);
    if (dateFromInput(value) < addLocalDays(tomorrow, 6)) {
      setWeekStart(dateInputValue(tomorrow));
    } else {
      setWeekStart(dateInputValue(addLocalDays(dateFromInput(value), -6)));
    }
  };

  const selectSuspensionDuration = (duration: '1' | '3' | '7' | '30' | 'indefinite') => {
    setSuspendDuration(duration);
    setSuspendDateError('');
    setCalendarOpen(false);
    if (duration === 'indefinite') {
      setSuspendDate('');
      setWeekStart(dateInputValue(addLocalDays(new Date(), 1)));
      return;
    }
    const date = addLocalDays(new Date(), Number(duration));
    const tomorrow = addLocalDays(new Date(), 1);
    setSuspendDate(dateInputValue(date));
    setWeekStart(dateInputValue(Number(duration) <= 7 ? tomorrow : addLocalDays(date, -6)));
    setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  };

  const submitStatus = async () => {
    if (!statusAccount || !result) return;
    if (targetStatus === 'suspended' && !suspensionDateValid) {
      setSuspendDateError(ADMIN_MESSAGES.suspensionDateInvalid);
      return;
    }
    if (targetStatus === 'suspended' && !SUSPENSION_REASON_TYPES.includes(reasonType as (typeof SUSPENSION_REASON_TYPES)[number])) {
      setReasonTypeError(ADMIN_MESSAGES.reasonTypeRequired);
      return;
    }
    const value = targetStatus === 'suspended' ? reason : internalNote;
    const validation = validateSafeText(value, {
      min: targetStatus === 'suspended' ? 10 : 0,
      max: 500,
      maxLines: 5,
      invalidMessage: targetStatus === 'suspended' ? ADMIN_MESSAGES.suspensionReasonInvalid : undefined,
      tooShortMessage: ADMIN_MESSAGES.reasonTooShort,
      tooLongMessage: ADMIN_MESSAGES.reasonTooLong,
      tooManyLinesMessage: ADMIN_MESSAGES.reasonTooManyLines,
    });
    if (!validation.ok) {
      setReasonError(validation.error);
      return;
    }
    setSubmitting(true);
    setModalError('');
    setModalSuccess('');
    try {
      const response = await fetch(`/api/admin/users/manage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: editingSuspensionReason ? 'reason_edit' : 'status_change',
          id: statusAccount.id,
          tostatus: targetStatus,
          reason: validation.value,
          reasontype: targetStatus === 'suspended' ? reasonType : null,
          suspendeduntil: targetStatus === 'suspended' ? suspendDate || null : null,
          expected_status_changed_at: statusAccount.statuschangedat,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || ADMIN_MESSAGES.serverError);
      const updatedAccount: AccountRow = {
        ...statusAccount,
        accountstatus: data.accountstatus,
        statusreason: data.statusreason,
        statusreasontype: data.statusreasontype,
        suspendeduntil: data.suspendeduntil,
        statuschangedby: data.statuschangedby,
        status_changed_by_name: data.status_changed_by_name,
        statuschangedat: data.statuschangedat,
      };
      setResult((current) => {
        if (!current) return current;
        const counts = { ...current.counts };
        if (statusAccount.accountstatus !== updatedAccount.accountstatus) {
          counts[statusAccount.accountstatus] = Math.max(0, counts[statusAccount.accountstatus] - 1);
          counts[updatedAccount.accountstatus] += 1;
        }
        const remainsInFilter = statusFilter === 'all' || updatedAccount.accountstatus === statusFilter;
        const accounts = current.accounts
          .map((account) => account.id === updatedAccount.id ? updatedAccount : account)
          .filter((account) => account.id !== updatedAccount.id || remainsInFilter);
        return {
          ...current,
          accounts,
          counts,
          total: current.total - (statusFilter !== 'all' && !remainsInFilter ? 1 : 0),
        };
      });
      if (details?.account.id === statusAccount.id) setDetails(null);
      setNotice(editingSuspensionReason
        ? 'Disable details updated.'
        : targetStatus === 'suspended'
          ? suspendDuration === 'indefinite'
            ? 'Account disabled until you enable it.'
            : `Account disabled until ${dateFromInput(suspendDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}.`
          : targetStatus === 'active'
            ? 'Account enabled.'
            : 'Account set under review.');
      setStatusAccount(null);
      setCalendarOpen(false);
      setModalError('');
      setModalSuccess('');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setModalError(safeStatusErrors.has(message) ? message : ADMIN_MESSAGES.serverError);
    } finally {
      setSubmitting(false);
    }
  };

  const openDetails = async (account: AccountRow) => {
    detailsReturnFocusRef.current = actionButtonRefs.current.get(account.id) || null;
    setOpenMenuId(null);
    setLoadingDetails(true);
    setDetails(null);
    try {
      const response = await fetch(`/api/admin/users/${account.id}`, { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load account details.');
      setDetails(data);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load account details.');
    } finally {
      setLoadingDetails(false);
    }
  };

  const openReset = (
    account: AccountRow,
    action: 'reset_password' | 'reset_pin',
    trigger?: HTMLElement,
  ) => {
    resetReturnFocusRef.current = trigger || actionButtonRefs.current.get(account.id) || null;
    setOpenMenuId(null);
    setResetAction(action);
    setResetAccount(account);
    setModalError('');
    setModalSuccess('');
  };

  const confirmReset = async () => {
    if (!resetAccount) return;
    setSubmitting(true);
    setModalError('');
    setModalSuccess('');
    try {
      const response = await fetch(`/api/admin/users/${resetAccount.id}/reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: resetAction }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      setNotice(data.message || (resetAction === 'reset_password' ? 'Password reset email sent.' : 'PIN reset.'));
      setReloadToken((current) => current + 1);
      setResetAccount(null);
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitCreateAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setCreateAccountError('');
    setCreateAccountSuccess('');
    try {
      const response = await fetch('/api/admin/users/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createAccountName,
          email: createAccountEmail,
          role: createAccountRole,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The account could not be created.');
      setCreateAccountSuccess(data.message || 'Account created.');
      setCreateAccountName('');
      setCreateAccountEmail('');
      setReloadToken((current) => current + 1);
      notifyRealtimeSync('users');
    } catch (error) {
      setCreateAccountError(error instanceof Error ? error.message : 'The account could not be created.');
    } finally {
      setSubmitting(false);
    }
  };

  const openSoftDeleteModal = (account: AccountRow) => {
    setOpenMenuId(null);
    setDeleteTarget(account);
    setDeleteReason(account.deletionrequestreason || '');
    setDeleteReasonError('');
    setModalError('');
    setModalSuccess('');
  };

  const submitSoftDelete = async () => {
    if (!deleteTarget) return;
    const validation = validateSafeText(deleteReason, {
      min: 0,
      max: 500,
      maxLines: 5,
      tooLongMessage: ADMIN_MESSAGES.reasonTooLong,
      tooManyLinesMessage: ADMIN_MESSAGES.reasonTooManyLines,
    });
    if (!validation.ok) {
      setDeleteReasonError(validation.error);
      return;
    }
    setSubmitting(true);
    setModalError('');
    setModalSuccess('');
    try {
      const response = await fetch('/api/admin/users/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'soft_delete',
          id: deleteTarget.id,
          reason: validation.value,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || ADMIN_MESSAGES.serverError);
      const isOwner = ['beach_owner', 'beach_manager'].includes(deleteTarget.role);
      if (details?.account.id === deleteTarget.id) setDetails(null);
      setDeleteTarget(null);
      setDeleteReason('');
      setNotice(data.message || 'Account deleted and stored for 30 days in Deleted Accounts.');
      setReloadToken((current) => current + 1);
      notifyRealtimeSync('users');
      if (isOwner) notifyRealtimeSync('beaches');
    } catch (error) {
      setModalError(error instanceof Error ? error.message : ADMIN_MESSAGES.serverError);
    } finally {
      setSubmitting(false);
    }
  };

  const submitRestoreAccount = async () => {
    if (!restoreTarget) return;
    setSubmitting(true);
    setModalError('');
    setModalSuccess('');
    try {
      const response = await fetch('/api/admin/users/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'restore',
          id: restoreTarget.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || ADMIN_MESSAGES.serverError);
      const isOwner = ['beach_owner', 'beach_manager'].includes(restoreTarget.role);
      if (details?.account.id === restoreTarget.id) setDetails(null);
      setRestoreTarget(null);
      setNotice(data.message || 'Account restored and set to active.');
      setReloadToken((current) => current + 1);
      notifyRealtimeSync('users');
      if (isOwner) notifyRealtimeSync('beaches');
    } catch (error) {
      setModalError(error instanceof Error ? error.message : ADMIN_MESSAGES.serverError);
    } finally {
      setSubmitting(false);
    }
  };

  const submitPermanentDelete = async () => {
    if (!permanentDeleteTarget || permanentDeleteConfirm.trim().toUpperCase() !== 'DELETE') return;
    setSubmitting(true);
    setModalError('');
    setModalSuccess('');
    try {
      const response = await fetch('/api/admin/users/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'permanent_delete',
          id: permanentDeleteTarget.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || ADMIN_MESSAGES.serverError);
      const isOwner = ['beach_owner', 'beach_manager'].includes(permanentDeleteTarget.role);
      if (details?.account.id === permanentDeleteTarget.id) setDetails(null);
      setPermanentDeleteTarget(null);
      setPermanentDeleteConfirm('');
      setNotice(data.message || 'Account permanently deleted.');
      setReloadToken((current) => current + 1);
      notifyRealtimeSync('users');
      if (isOwner) notifyRealtimeSync('beaches');
    } catch (error) {
      setModalError(error instanceof Error ? error.message : ADMIN_MESSAGES.serverError);
    } finally {
      setSubmitting(false);
    }
  };

  const submitCancelDeletionRequest = async () => {
    if (!cancelRequestTarget) return;
    setSubmitting(true);
    setModalError('');
    setModalSuccess('');
    try {
      const response = await fetch('/api/admin/users/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancel_deletion_request',
          id: cancelRequestTarget.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || ADMIN_MESSAGES.serverError);
      if (details?.account.id === cancelRequestTarget.id) setDetails(null);
      setCancelRequestTarget(null);
      setNotice(data.message || 'Deletion request cancelled and user notified.');
      setReloadToken((current) => current + 1);
      notifyRealtimeSync('users');
    } catch (error) {
      setModalError(error instanceof Error ? error.message : ADMIN_MESSAGES.serverError);
    } finally {
      setSubmitting(false);
    }
  };

  const statusOptions: Array<{ value: StatusFilter; label: string }> = [
    { value: 'all', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'under_review', label: 'Under review' },
    { value: 'suspended', label: 'Disabled' },
  ];
  const weekDates = weekStart
    ? Array.from({ length: 7 }, (_, index) => dateInputValue(addLocalDays(dateFromInput(weekStart), index)))
    : [];
  const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const calendarGridStart = addLocalDays(monthStart, -monthStart.getDay());
  const calendarDates = Array.from({ length: 42 }, (_, index) => addLocalDays(calendarGridStart, index));
  const minDate = suspendDateMin ? dateFromInput(suspendDateMin) : addLocalDays(new Date(), 1);
  const canGoToPreviousMonth = monthStart > new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const maxDate = suspendDateMax ? dateFromInput(suspendDateMax) : addLocalDays(new Date(), 365);
  const canGoToNextMonth = monthStart < new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);
  const suspensionDateValid = suspendDuration === 'indefinite'
    ? !suspendDate
    : Boolean(suspendDate && validateSuspensionEndDate(suspendDate).ok);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[22px] font-medium leading-tight text-[var(--color-title)]">User management</h1>
          <p className="mt-1 text-sm font-normal text-[var(--color-text-secondary)]">Visitor and beach owner accounts</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateAccountOpen(true);
            setCreateAccountError('');
            setCreateAccountSuccess('');
          }}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--btn-primary-bg)] px-4 text-sm font-medium text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create account
        </button>
      </div>

      <div className="inline-flex flex-wrap w-fit max-w-full gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-1" role="tablist" aria-label="Account category">
        {([
          { role: 'users', label: 'Users' },
          { role: 'beach_owner', label: 'Beach owners' },
          { role: 'deletion_requests', label: 'Deletion requests' },
          { role: 'deleted', label: 'Deleted accounts' },
        ] as const).map((tab) => {
          const count = result?.roleCounts?.[tab.role];
          const badgeClass =
            tab.role === 'deletion_requests' && typeof count === 'number' && count > 0
              ? 'ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              : tab.role === 'deleted' && typeof count === 'number' && count > 0
                ? 'ml-1.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                : 'ml-1.5 font-normal text-[var(--color-text-secondary)]';
          return (
            <button
              key={tab.role}
              type="button"
              role="tab"
              aria-selected={roleTab === tab.role}
              onClick={() => {
                if (roleTab === tab.role) return;
                setRoleTab(tab.role);
                setStatusFilter('all');
                setPage(1);
                setOpenMenuId(null);
                setDetails(null);
              }}
              className={`min-h-10 rounded-lg border px-3.5 py-2 text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
                roleTab === tab.role
                  ? 'border-[var(--color-title)] bg-[var(--color-surface)] font-medium text-[var(--color-title)]'
                  : 'border-transparent bg-transparent font-normal text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
              }`}
            >
              {tab.label}
              <span className={badgeClass}>{count ?? '...'}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="space-y-3 border-b border-[var(--color-border)] p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--field-focus)]" aria-hidden="true" />
              <input
                type="search"
                value={search}
                maxLength={60}
                onChange={(event) => updateSearch(event.target.value)}
                placeholder={
                  roleTab === 'users'
                    ? 'Search by name or email'
                    : roleTab === 'beach_owner'
                      ? 'Search owners by name, email or beach'
                      : roleTab === 'deletion_requests'
                        ? 'Search deletion requests by name, email or beach'
                        : 'Search deleted accounts by name, email or beach'
                }
                aria-label={
                  roleTab === 'users'
                    ? 'Search by name or email'
                    : roleTab === 'beach_owner'
                      ? 'Search beach owners'
                      : roleTab === 'deletion_requests'
                        ? 'Search deletion requests'
                        : 'Search deleted accounts'
                }
                aria-invalid={Boolean(searchError)}
                className="ui-field h-11 min-h-11 w-full !rounded-[10px] !pl-10"
              />
              {searchError && <p className="absolute left-2 top-full z-10 mt-1 rounded bg-[var(--color-surface)] px-2 ui-feedback-error" role="alert">{searchError}</p>}
            </div>
            {(roleTab === 'users' || roleTab === 'beach_owner') && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by account status">
                {statusOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setStatusFilter(option.value);
                      setPage(1);
                    }}
                    aria-pressed={statusFilter === option.value}
                    className={`min-h-10 rounded-full border px-3 text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
                      statusFilter === option.value
                        ? 'border-[var(--color-navy)] bg-[var(--color-navy)] font-medium text-[var(--color-surface)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] font-normal text-[var(--color-text-secondary)] hover:border-[var(--color-title)] hover:text-[var(--color-title)]'
                    }`}
                  >
                    {option.label} <span className={statusFilter === option.value ? 'ml-1 opacity-85' : 'ml-1'}>{result?.counts?.[option.value] ?? '...'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {roleTab === 'deletion_requests' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                User account deletion requests are processed over <strong>7 days</strong> and the user is notified while on process. You can process a deletion early (moves to the 30-day Deleted Accounts archive) or cancel the request.
              </p>
            </div>
          )}
          {roleTab === 'deleted' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              <Trash2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                Deleted user and beach owner accounts are stored here for <strong>30 days</strong> before automatic permanent removal. Restoring a beach owner also restores their linked beach listing.
              </p>
            </div>
          )}
        </div>

        <div className={openMenuId ? 'min-h-[340px]' : ''}>
          {loading ? (
            Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="grid min-h-16 grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-3 border-b border-[var(--color-border)] px-3 py-3 min-[520px]:grid-cols-[40px_minmax(0,1fr)_minmax(90px,130px)_minmax(110px,150px)_40px] sm:px-5">
                <div className="skeleton h-10 w-10 !rounded-full" />
                <div className="space-y-2"><div className="skeleton h-4 w-36 max-w-full" /><div className="skeleton h-3 w-48 max-w-full" /></div>
                <div className="hidden min-[520px]:block"><div className="skeleton h-6 w-20 !rounded-full" /></div>
                <div className="hidden min-[520px]:block"><div className="skeleton h-4 w-24" /></div>
                <div className="skeleton h-10 w-10 !rounded-lg" />
              </div>
            ))
          ) : loadError ? (
            <div className="px-5 py-12 text-center text-sm font-normal text-[var(--color-danger)]" role="alert">{loadError}</div>
          ) : !result?.accounts.length ? (
            <div className="flex flex-col items-center justify-center gap-2 px-5 py-12 text-center">
              <p className="text-sm font-normal text-[var(--color-text-secondary)]">
                {roleTab === 'deletion_requests'
                  ? 'No pending user deletion requests.'
                  : roleTab === 'deleted'
                    ? 'No deleted accounts in the 30-day recovery archive.'
                    : 'No accounts found.'}
              </p>
              {(search || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    updateSearch('');
                    setStatusFilter('all');
                    setPage(1);
                  }}
                  className="min-h-10 rounded-lg px-3 text-sm font-medium text-[var(--color-title)] underline underline-offset-2 hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : result.accounts.map((account, rowIndex) => {
            const disabled = account.id === result.currentAdminId;
            const isAdmin = account.role === 'admin';
            const canManageStatus = !disabled && !isAdmin && ['user', 'beach_owner', 'beach_manager'].includes(account.role);
            const openMenuUpward = result.accounts.length >= 3 && rowIndex >= result.accounts.length - 2;
            const initials = account.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'U';
            const joined = new Date(account.joined);
            const joinedDate = Number.isNaN(joined.getTime())
              ? 'Unknown date'
              : joined.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            const isDeletedTab = roleTab === 'deleted';
            const isDeletionRequestTab = roleTab === 'deletion_requests';

            if (isDeletedTab || isDeletionRequestTab) {
              return (
                <div
                  key={account.id}
                  className="flex flex-col gap-3 border-b border-[var(--color-border)] px-3 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--color-bg)] sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div
                      aria-hidden="true"
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
                        isDeletedTab
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                          : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--color-title)]" title={account.name}>
                          {account.name}
                        </span>
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-normal ${
                          account.role === 'beach_owner' || account.role === 'beach_manager'
                            ? 'border-brand-teal-200 bg-brand-teal-50 text-brand-teal-700 dark:border-brand-teal-800 dark:bg-brand-teal-950/50 dark:text-brand-teal-300'
                            : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)]'
                        }`}>
                          {formatRole(account.role)}
                        </span>
                        {isDeletedTab ? (
                          <>
                            <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                              {account.days_until_purge ?? 0} {(account.days_until_purge ?? 0) === 1 ? 'day' : 'days'} left to restore
                            </span>
                            <span className="inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5 text-xs text-[var(--color-text-secondary)]">
                              {account.deletesource === 'user_request' ? 'User request' : 'Admin deleted'}
                            </span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            On process · {account.days_until_scheduled_deletion ?? 7}d left
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[13px] text-[var(--color-text-secondary)]" title={account.email}>
                        {account.email}
                      </p>
                      {account.beach_names.length > 0 && (
                        <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                          Beach: <span className="font-medium text-[var(--color-title)]">{account.beach_names.join(', ')}</span>
                        </p>
                      )}
                      {isDeletedTab ? (
                        <div className="mt-1 space-y-0.5 text-xs text-[var(--color-text-secondary)]">
                          {account.deletereason && (
                            <p className="truncate text-[var(--color-text)]" title={account.deletereason}>
                              Reason: {account.deletereason}
                            </p>
                          )}
                          <p>
                            Deleted by {account.deleted_by_name || 'Administrator'} on {formatDate(account.deletedat)} · Purges {formatDate(account.purgeafter)}
                          </p>
                        </div>
                      ) : (
                        <div className="mt-1 space-y-0.5 text-xs text-[var(--color-text-secondary)]">
                          {account.deletionrequestreason && (
                            <p className="truncate text-[var(--color-text)]" title={account.deletionrequestreason}>
                              Reason: {account.deletionrequestreason}
                            </p>
                          )}
                          <p>
                            Requested {formatDate(account.deletionrequestedat)} · Scheduled deletion on {formatDate(account.deletionscheduledfor)}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 pl-[52px] lg:pl-0">
                    {isDeletedTab ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreTarget(account);
                            setModalError('');
                            setModalSuccess('');
                          }}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-brand-teal-600/30 bg-brand-teal-50 px-3 py-1.5 text-xs font-semibold text-brand-teal-700 hover:bg-brand-teal-100 dark:bg-brand-teal-950/50 dark:text-brand-teal-300 dark:hover:bg-brand-teal-900/50 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPermanentDeleteTarget(account);
                            setPermanentDeleteConfirm('');
                            setModalError('');
                            setModalSuccess('');
                          }}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Purge
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openSoftDeleteModal(account)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete now
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelRequestTarget(account);
                            setModalError('');
                            setModalSuccess('');
                          }}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-title)] hover:border-[var(--field-focus)] cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void openDetails(account)}
                      aria-label={`View details for ${account.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] hover:border-[var(--field-focus)] cursor-pointer"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={account.id}
                className="grid min-h-16 grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-3 border-b border-[var(--color-border)] px-3 py-2.5 transition-colors last:border-b-0 hover:bg-[var(--color-bg)] min-[520px]:grid-cols-[40px_minmax(0,1fr)_minmax(90px,130px)_minmax(110px,150px)_40px] sm:px-5"
              >
                <div aria-hidden="true" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-teal-50 text-sm font-medium text-brand-teal-700">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-[var(--color-title)]" title={account.name}>{account.name}</span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-normal text-[var(--color-text-secondary)]">
                      <span className={`h-1.5 w-1.5 rounded-full ${
                        account.accountstatus === 'active'
                          ? 'bg-[var(--color-success)]'
                          : account.accountstatus === 'under_review'
                            ? 'bg-brand-sun-500'
                            : 'bg-[var(--color-danger)]'
                      }`} aria-hidden="true" />
                      {statusLabels[account.accountstatus]}
                    </span>
                    {account.deletionrequeststatus === 'pending' && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Deletion on process · {account.days_until_scheduled_deletion ?? 7}d left
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[13px] font-normal text-[var(--color-text-secondary)]" title={account.email}>{account.email}</p>
                  {roleTab === 'beach_owner' && (
                    <p className="truncate text-xs font-normal text-[var(--color-text-secondary)]" title={account.beach_names.join(', ') || 'No beach linked'}>
                      {account.beach_names.join(', ') || 'No beach linked'}
                    </p>
                  )}
                  <span className={`mt-1 inline-flex max-w-full truncate rounded-full border px-2 py-0.5 text-xs font-normal min-[520px]:hidden ${
                    isAdmin
                      ? 'border-[var(--color-border)] bg-brand-navy-50 text-[var(--color-title)]'
                      : account.role === 'beach_owner' || account.role === 'beach_manager'
                        ? 'border-brand-teal-200 bg-brand-teal-50 text-brand-teal-700'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)]'
                  }`}>
                    {formatRole(account.role)}
                  </span>
                </div>
                <div className="hidden min-w-0 min-[520px]:block">
                  <span className={`inline-flex max-w-full truncate rounded-full border px-2.5 py-1 text-xs font-normal ${
                    isAdmin
                      ? 'border-[var(--color-border)] bg-brand-navy-50 text-[var(--color-title)]'
                      : account.role === 'beach_owner' || account.role === 'beach_manager'
                        ? 'border-brand-teal-200 bg-brand-teal-50 text-brand-teal-700'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)]'
                  }`}>
                    {formatRole(account.role)}
                  </span>
                </div>
                <time dateTime={account.joined} className="hidden whitespace-nowrap text-right text-[13px] font-normal text-[var(--color-text-secondary)] min-[520px]:block">
                  {joinedDate}
                </time>
                <div className="relative justify-self-end">
                  <button
                    type="button"
                    ref={(element) => {
                      if (element) actionButtonRefs.current.set(account.id, element);
                      else actionButtonRefs.current.delete(account.id);
                    }}
                    aria-label={`More actions for ${account.name}`}
                    aria-expanded={openMenuId === account.id}
                    onClick={() => setOpenMenuId(openMenuId === account.id ? null : account.id)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] transition-colors hover:border-[var(--field-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {openMenuId === account.id && (
                    <div className={`absolute right-0 z-30 w-52 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-[var(--shadow-soft)] ${openMenuUpward ? 'bottom-full mb-1' : 'mt-1'}`}>
                      <p className="px-2.5 py-2 text-xs font-normal text-[var(--color-text-secondary)] min-[520px]:hidden">Joined {joinedDate}</p>
                      <ActionItem icon={<Eye />} label="View" onClick={() => void openDetails(account)} />
                      {disabled && <p className="px-2.5 py-2 text-left text-xs font-normal text-[var(--color-text-secondary)]">You cannot change your own account status.</p>}
                      {canManageStatus && account.accountstatus === 'active' && <ActionItem icon={<Clock />} label="Set under review" onClick={() => openStatus(account, 'under_review')} />}
                      {canManageStatus && ['active', 'under_review'].includes(account.accountstatus) && <ActionItem icon={<Shield />} label="Disable" onClick={() => openStatus(account, 'suspended')} />}
                      {canManageStatus && account.accountstatus === 'suspended' && <ActionItem icon={<Shield />} label="Edit reason" onClick={() => openStatus(account, 'suspended')} />}
                      {canManageStatus && ['under_review', 'suspended'].includes(account.accountstatus) && <ActionItem icon={<Shield />} label="Enable" onClick={() => openStatus(account, 'active')} />}
                      {!disabled && account.role === 'user' && <ActionItem icon={<Mail />} label="Reset password" onClick={() => openReset(account, 'reset_password')} />}
                      {!disabled && account.role === 'beach_owner' && <ActionItem icon={<Shield />} label="Reset PIN" onClick={() => openReset(account, 'reset_pin')} />}
                      {canManageStatus && account.deletionrequeststatus === 'pending' && (
                        <ActionItem
                          icon={<Ban />}
                          label="Cancel deletion request"
                          onClick={() => {
                            setOpenMenuId(null);
                            setCancelRequestTarget(account);
                            setModalError('');
                            setModalSuccess('');
                          }}
                        />
                      )}
                      {canManageStatus && (
                        <>
                          <div className="my-1 border-t border-[var(--color-border)]" />
                          <ActionItem
                            icon={<Trash2 />}
                            label="Delete account"
                            danger
                            onClick={() => openSoftDeleteModal(account)}
                          />
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-3 sm:px-4">
          <span className="text-xs font-normal text-[var(--color-text-secondary)]">
            {result ? `${result.accounts.length} of ${result.total} accounts · Page ${page} of ${Math.max(1, Math.ceil(result.total / 10))}` : 'Loading accounts...'}
          </span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <button type="button" disabled={loading || page >= Math.ceil((result?.total || 0) / 10)} onClick={() => setPage(page + 1)} className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:opacity-40" aria-label="Next page"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </div>
      </div>

      {notice && (
        <div role="status" className="fixed bottom-5 right-5 z-40 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 pr-9 text-sm font-medium text-[var(--color-title)] shadow-lg">
          <button type="button" onClick={() => setNotice('')} className="absolute right-2 top-2 p-1 text-[var(--color-text-secondary)] cursor-pointer" aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
          {notice}
        </div>
      )}

      {statusAccount && (
        <DialogFrame
          onClose={closeStatus}
          initialFocus={targetStatus === 'suspended' ? reasonTypeRef : undefined}
          labelledBy="account-status-title"
          lockBodyScroll
          returnFocusRef={statusReturnFocusRef}
          closeOnBackdrop
          structured
          size="wide"
        >
          <AccountDialogHeader
            titleId="account-status-title"
            title={targetStatus === 'suspended'
              ? editingSuspensionReason ? 'Edit disable reason' : 'Disable this account'
              : targetStatus === 'under_review' ? 'Set under review' : 'Enable this account'}
            description={targetStatus === 'suspended'
              ? 'The user is signed out right away.'
              : targetStatus === 'under_review'
                ? 'The account stays usable while you look into it. Only admins can see your note.'
                : 'Restore access to this account.'}
            onClose={closeStatus}
          />
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <AccountUserBlock account={statusAccount} />
          {targetStatus === 'suspended' ? (
            <div className="space-y-4">
              <section aria-labelledby="suspension-duration-label">
                <h3 id="suspension-duration-label" className="ui-label">Duration</h3>
                <div className="mt-2 grid grid-cols-5 gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-1" role="group" aria-label="Suspension duration">
                  {([
                    { value: '1', label: '1 day' },
                    { value: '3', label: '3 days' },
                    { value: '7', label: '7 days' },
                    { value: '30', label: '30 days' },
                    { value: 'indefinite', label: 'Until lifted' },
                  ] as const).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={suspendDuration === option.value}
                      onClick={() => selectSuspensionDuration(option.value)}
                      className={`min-h-11 rounded-[var(--radius-sm)] px-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
                        suspendDuration === option.value
                          ? 'border border-[var(--color-title)] bg-[var(--color-title)] text-[var(--color-surface)]'
                          : 'border border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)]'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </section>

              <section aria-labelledby="suspension-ends-label">
                <div className="flex items-center justify-between gap-2">
                  <h3 id="suspension-ends-label" className="ui-label uppercase tracking-wide text-[var(--color-text-secondary)]">Ends on</h3>
                  {suspendDuration !== 'indefinite' && <button
                    ref={calendarTriggerRef}
                    type="button"
                    aria-expanded={calendarOpen}
                    onClick={() => {
                      if (!calendarOpen && suspendDate) setCalendarMonth(dateFromInput(suspendDate));
                      setCalendarOpen((open) => !open);
                    }}
                    className="min-h-11 px-2 text-xs font-medium text-[var(--color-title)] underline underline-offset-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      {calendarOpen ? 'Close calendar' : 'Open full calendar'}
                    </span>
                  </button>}
                </div>
                {suspendDuration !== 'indefinite' && <div className="mt-2 grid grid-cols-7 gap-1" role="group" aria-label="Choose an end date">
                  {weekDates.map((dateValue) => {
                    const date = dateFromInput(dateValue);
                    const selected = dateValue === suspendDate;
                    return (
                      <button
                        key={dateValue}
                        type="button"
                        aria-label={date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                        aria-pressed={selected}
                        onClick={() => selectSuspensionDate(dateValue)}
                        className={`flex min-h-14 min-w-0 flex-col items-center justify-center rounded-[var(--radius-md)] px-0.5 text-xs font-medium border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
                          selected
                            ? 'border-2 border-[var(--field-focus)] bg-[var(--color-bg)] text-[var(--color-title)]'
                            : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                        }`}
                      >
                        <span className="text-[11px] font-medium opacity-80">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                        <span className="mt-0.5 text-sm">{date.getDate()}</span>
                      </button>
                    );
                  })}
                </div>
                }
                {suspendDuration !== 'indefinite' && suspendDate && (
                  <p className="mt-2 ui-card-body text-[var(--color-text-secondary)]">
                    Access returns on {formatLongDate(suspendDate)}.
                  </p>
                )}
                {calendarOpen && suspendDuration !== 'indefinite' && (
                  <div className="mt-3 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-bg)] p-3 shadow-[var(--shadow-soft)]">
                    <div className="mb-3 flex items-center justify-between">
                      <button
                        type="button"
                        disabled={!canGoToPreviousMonth}
                        onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                        aria-label="Previous month"
                        className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] text-[var(--color-text)] hover:bg-[var(--color-surface)] disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="ui-card-title text-sm">
                        {calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                      </span>
                      <button
                        type="button"
                        disabled={!canGoToNextMonth}
                        onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
                        aria-label="Next month"
                        className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] text-[var(--color-text)] hover:bg-[var(--color-surface)] disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mb-1 grid grid-cols-7 text-center ui-feedback text-[var(--color-text-secondary)]">
                      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => <span key={day} className="py-1">{day}</span>)}
                    </div>
                    <div className="grid grid-cols-7 gap-1">
                      {calendarDates.map((date) => {
                        const value = dateInputValue(date);
                        const disabled = value < suspendDateMin || value > suspendDateMax;
                        const selected = value === suspendDate;
                        return (
                          <button
                            key={value}
                            type="button"
                            disabled={disabled}
                            aria-label={date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                            aria-pressed={selected}
                            onClick={() => {
                              selectSuspensionDate(value);
                              setCalendarOpen(false);
                            }}
                            className={`min-h-10 rounded-[var(--radius-sm)] text-xs font-medium border disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
                              selected ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] ring-2 ring-brand-teal-600/25 dark:ring-brand-teal-400/25' : date.getMonth() === calendarMonth.getMonth() ? 'border-transparent text-[var(--color-text)] hover:bg-[var(--color-surface)]' : 'border-transparent text-[var(--color-text-secondary)]'
                            }`}
                          >
                            {date.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {suspendDateError && <p role="alert" className="mt-1 flex items-center gap-1.5 ui-feedback-error"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{suspendDateError}</p>}
              </section>

              <label className="ui-label">
                Reason type <span className="text-[var(--color-text-secondary)]">(Required)</span>
                <select
                  ref={reasonTypeRef}
                  required
                  value={reasonType}
                  onBlur={() => {
                    if (!reasonType) setReasonTypeError(ADMIN_MESSAGES.reasonTypeRequired);
                  }}
                  onChange={(event) => {
                    setReasonType(event.target.value);
                    setReasonTypeError('');
                  }}
                  aria-invalid={Boolean(reasonTypeError)}
                  aria-describedby={reasonTypeError ? 'suspension-reason-type-error' : undefined}
                  className={`mt-1.5 ui-field ${reasonTypeError ? '!border-[var(--color-danger)]' : ''}`}
                >
                  <option value="">Choose a reason type</option>
                  {SUSPENSION_REASON_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                {reasonTypeError && <span id="suspension-reason-type-error" role="alert" className="mt-1 flex items-center gap-1.5 ui-feedback-error"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{reasonTypeError}</span>}
              </label>
              <label className="ui-label">
                Reason shown to the user <span className="text-[var(--color-text-secondary)]">(Required)</span>
                <textarea
                  ref={reasonRef}
                  value={reason}
                  required
                  maxLength={500}
                  placeholder="Explain why this account is being disabled…"
                  onBlur={() => {
                    if (!reason.trim()) setReasonError(ADMIN_MESSAGES.reasonTooShort);
                  }}
                  onChange={(event) => {
                    setReason(event.target.value);
                    const validation = validateSafeText(event.target.value, {
                      min: 10,
                      max: 500,
                      maxLines: 5,
                      invalidMessage: ADMIN_MESSAGES.suspensionReasonInvalid,
                      tooShortMessage: ADMIN_MESSAGES.reasonTooShort,
                      tooLongMessage: ADMIN_MESSAGES.reasonTooLong,
                      tooManyLinesMessage: ADMIN_MESSAGES.reasonTooManyLines,
                    });
                    setReasonError(validation.ok ? '' : validation.error);
                  }}
                  rows={3}
                  aria-invalid={Boolean(reasonError)}
                  aria-describedby="suspension-reason-error"
                  className={`mt-1.5 ui-field min-h-[72px] resize-y ${reasonError ? '!border-[var(--color-danger)]' : ''}`}
                  id="suspension-reason"
                />
                <span id="suspension-reason-error" role={reasonError ? 'alert' : undefined} className="mt-1 flex justify-between gap-3 ui-feedback text-[var(--color-text-secondary)]">
                  <span className={`inline-flex items-center gap-1.5 ${reasonError ? 'text-[var(--color-danger)]' : ''}`}>{reasonError && <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{reasonError}</span>
                  <span className="shrink-0">{reason.length} / 500</span>
                </span>
              </label>
              {suspendDuration === 'indefinite' && <p className="ui-card-body text-[var(--color-text-secondary)]">Access returns when you enable the account.</p>}
              {['beach_owner', 'beach_manager'].includes(statusAccount.role) && (
                <p className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-3 ui-card-body">
                  Their beach listing will be hidden from the public pages and the map until the account is enabled. Nothing is deleted.
                </p>
              )}
            </div>
          ) : (
            <label className="ui-label">
              {targetStatus === 'under_review' ? 'Internal note' : 'Optional note'} <span className="text-[var(--color-text-secondary)]">(Optional)</span>
              <textarea value={internalNote} maxLength={500} rows={targetStatus === 'under_review' ? 5 : 3} placeholder={targetStatus === 'under_review' ? 'What are you checking?' : ''} onChange={(event) => setInternalNote(event.target.value)} className={`mt-1.5 ui-field min-h-20 resize-y ${internalNote && !validateSafeText(internalNote, { max: 500 }).ok ? '!border-[var(--color-danger)]' : ''}`} />
              {internalNote && !validateSafeText(internalNote, { max: 500 }).ok && <span className="mt-1 flex items-center gap-1.5 ui-feedback-error"><AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{SAFE_TEXT_MESSAGES.invalid}</span>}
              <span className="mt-1 block text-right ui-feedback text-[var(--color-text-secondary)]">{internalNote.length}/500</span>
            </label>
          )}
          {modalError && <p role="alert" className="rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-2 ui-feedback-error">{modalError}</p>}
          {modalSuccess && <p role="status" className="ui-feedback-success">{modalSuccess}</p>}
          </div>
          <AccountDialogFooter>
            <button
              type="button"
              disabled={submitting}
              onClick={closeStatus}
              className="btn-secondary min-h-12 disabled:opacity-50"
            >
              Cancel
            </button>
            {targetStatus === 'suspended' && (
              <button
                type="button"
                disabled={submitting || Boolean(modalSuccess) || !reasonType || !reasonValidation.ok || !suspensionDateValid}
                onClick={() => void submitStatus()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-danger)] px-5 text-sm font-medium text-[var(--color-surface)] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingSuspensionReason ? 'Save disable details' : 'Disable account'}
              </button>
            )}
            {targetStatus !== 'suspended' && (
              <button
                type="button"
                disabled={submitting || Boolean(modalSuccess) || Boolean(internalNote && !validateSafeText(internalNote, { max: 500 }).ok)}
                onClick={() => void submitStatus()}
                className="btn-primary min-h-12 gap-2 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {targetStatus === 'under_review' ? 'Set under review' : 'Enable account'}
              </button>
            )}
          </AccountDialogFooter>
          {showDiscardConfirmation && (
            <div className="fixed inset-0 z-[140] flex items-center justify-center p-4" style={{ backgroundColor: 'color-mix(in srgb, var(--color-title) 55%, transparent)' }}>
              <div
                ref={discardDialogRef}
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="discard-status-title"
                className="ui-modal w-full max-w-sm p-5 sm:p-6 shadow-2xl"
                onKeyDown={(event) => {
                  if (event.key !== 'Tab') return;
                  event.stopPropagation();
                  const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
                  if (!buttons.length) return;
                  if (event.shiftKey && document.activeElement === buttons[0]) {
                    event.preventDefault();
                    buttons[buttons.length - 1].focus();
                  } else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
                    event.preventDefault();
                    buttons[0].focus();
                  }
                }}
              >
                <h3 id="discard-status-title" className="ui-modal-title">Discard changes?</h3>
                <p className="mt-1 ui-modal-body">Your unsaved changes will be lost.</p>
                <div className="mt-5 flex justify-end gap-2">
                  <button type="button" onClick={() => { setShowDiscardConfirmation(false); (targetStatus === 'suspended' ? reasonRef.current : undefined)?.focus(); }} className="btn-secondary">Keep editing</button>
                  <button type="button" onClick={discardStatusChanges} className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-danger)] px-4 text-sm font-medium text-[var(--color-surface)] hover:opacity-90 cursor-pointer">Discard</button>
                </div>
              </div>
            </div>
          )}
        </DialogFrame>
      )}

      {(details || loadingDetails) && (
        <DialogFrame
          onClose={() => setDetails(null)}
          labelledBy="account-details-title"
          returnFocusRef={detailsReturnFocusRef}
          structured
          size="wide"
          lockBodyScroll
        >
          {loadingDetails ? (
            <>
              <AccountDialogHeader titleId="account-details-title" title="Account details" onClose={() => setDetails(null)} />
              <div className="flex min-h-0 flex-1 items-center justify-center">
                <Loader2 className="h-7 w-7 animate-spin text-[var(--color-title)]" aria-label="Loading account details" />
              </div>
            </>
          ) : details && (
            <>
              <AccountDialogHeader
                titleId="account-details-title"
                title={details.account.name}
                description={details.account.email}
                onClose={() => setDetails(null)}
              />
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
                <AccountUserBlock account={details.account} compact>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {details.account.deletedat ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                        Deleted · {details.account.days_until_purge ?? 0}d left
                      </span>
                    ) : (
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-normal ${statusStyle(details.account.accountstatus)}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${
                          details.account.accountstatus === 'active'
                            ? 'bg-[var(--color-success)]'
                            : details.account.accountstatus === 'suspended'
                              ? 'bg-[var(--color-danger)]'
                              : 'bg-brand-sun-600'
                        }`} aria-hidden="true" />
                        {statusLabels[details.account.accountstatus]}
                      </span>
                    )}
                    {details.account.deletionrequeststatus === 'pending' && !details.account.deletedat && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Deletion on process · {details.account.days_until_scheduled_deletion ?? 7}d left
                      </span>
                    )}
                  </div>
                </AccountUserBlock>
                {details.account.deletedat && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200 space-y-1">
                    <p className="font-semibold">30-Day Deleted Account Retention</p>
                    <p>Deleted on {formatDate(details.account.deletedat)} · Permanent purge on {formatDate(details.account.purgeafter)}</p>
                    {details.account.deletereason && <p>Reason: {details.account.deletereason}</p>}
                  </div>
                )}
                {details.account.deletionrequeststatus === 'pending' && !details.account.deletedat && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 space-y-1">
                    <p className="font-semibold">7-Day User Deletion Request On Process</p>
                    <p>Requested on {formatDate(details.account.deletionrequestedat)} · Scheduled for {formatDate(details.account.deletionscheduledfor)}</p>
                    {details.account.deletionrequestreason && <p>User reason: {details.account.deletionrequestreason}</p>}
                  </div>
                )}
                {details.account.beach_names?.length > 0 && (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Linked beach: <span className="font-medium text-[var(--color-title)]">{details.account.beach_names.join(', ')}</span>
                  </p>
                )}
                <dl className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] p-4 sm:grid-cols-3">
                  <div className="min-w-0">
                    <dt className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">Reason</dt>
                    <dd className="mt-1 break-words ui-card-title text-[var(--color-title)]">{details.account.statusreason || 'No reason recorded'}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">Changed by</dt>
                    <dd className="mt-1 break-words ui-card-title text-[var(--color-title)]">{details.changedby?.fullname || details.changedby?.email || 'System'}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">Duration</dt>
                    <dd className="mt-1 break-words ui-card-title text-[var(--color-title)]">
                      {details.account.accountstatus === 'suspended'
                        ? details.account.suspendeduntil ? formatDate(details.account.suspendeduntil) : 'Until lifted'
                        : 'Not disabled'}
                    </dd>
                  </div>
                </dl>
                {details.account.statuschangedat && (
                  <p className="ui-feedback text-[var(--color-text-secondary)]">
                    Changed {formatDate(details.account.statuschangedat)}
                  </p>
                )}
                <section aria-labelledby="account-history-title">
                  <h3 id="account-history-title" className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">History</h3>
                  <div className="mt-2 space-y-2">
                    {details.history.length ? [...details.history]
                      .sort((left, right) => new Date(right.createdat).getTime() - new Date(left.createdat).getTime())
                      .map((item) => (
                        <div key={item.id} className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 ui-card-body">
                          <div className="flex flex-wrap justify-between gap-2 font-medium text-[var(--color-title)]">
                            <span>{item.action === 'status_change' ? `${item.fromstatus || 'Created'} → ${item.tostatus || 'Updated'}` : item.action === 'reason_edit' ? 'Disable reason updated' : item.action === 'reset_pin' ? 'PIN reset' : 'Password reset email'}</span>
                            <time dateTime={item.createdat} className="ui-feedback text-[var(--color-text-secondary)]">{formatDate(item.createdat)}</time>
                          </div>
                          {item.reasontype && <p className="mt-1 text-[var(--color-text-secondary)]">{item.reasontype}</p>}
                          {item.reason && <p className="mt-1 whitespace-pre-wrap text-[var(--color-text)]">{item.reason}</p>}
                        </div>
                      ))
                      : <p className="rounded-[var(--radius-md)] border border-dashed border-[var(--color-border)] px-4 py-6 text-center ui-card-body text-[var(--color-text-secondary)]">No account history yet.</p>}
                  </div>
                </section>
              </div>
              <AccountDialogFooter>
                {details.account.deletedat ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const account = details.account;
                        setDetails(null);
                        setRestoreTarget(account);
                        setModalError('');
                        setModalSuccess('');
                      }}
                      className="btn-primary min-h-12 flex-1 gap-2"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Restore account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const account = details.account;
                        setDetails(null);
                        setPermanentDeleteTarget(account);
                        setPermanentDeleteConfirm('');
                        setModalError('');
                        setModalSuccess('');
                      }}
                      className="min-h-12 flex-1 rounded-[var(--radius-md)] border border-[var(--color-danger-border)] px-3 text-sm font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] cursor-pointer"
                    >
                      Delete permanently
                    </button>
                  </>
                ) : details.account.id !== result?.currentAdminId && details.account.role !== 'admin' ? (
                  <>
                    {details.account.role === 'user' || details.account.role === 'beach_owner' ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          const account = details.account;
                          openReset(account, account.role === 'beach_owner' ? 'reset_pin' : 'reset_password', actionButtonRefs.current.get(account.id) || event.currentTarget);
                          setDetails(null);
                        }}
                        className="btn-secondary !normal-case !font-medium !tracking-normal min-h-12 min-w-0 flex-1 whitespace-normal leading-tight text-xs sm:text-sm"
                      >
                        {details.account.role === 'beach_owner' ? 'Reset PIN' : 'Reset password'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDetails(null)}
                        className="btn-secondary !normal-case !font-medium !tracking-normal min-h-12 min-w-0 flex-1 whitespace-normal leading-tight text-xs sm:text-sm"
                      >
                        Close
                      </button>
                    )}
                    {details.account.accountstatus === 'suspended' ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          const account = details.account;
                          setDetails(null);
                          openStatus(account, 'suspended', actionButtonRefs.current.get(account.id) || event.currentTarget);
                        }}
                        className="btn-secondary !normal-case !font-medium !tracking-normal min-h-12 min-w-0 flex-1 whitespace-normal leading-tight text-xs sm:text-sm"
                      >
                        Edit disable reason
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(event) => {
                          const account = details.account;
                          setDetails(null);
                          openStatus(account, account.accountstatus === 'under_review' ? 'active' : 'under_review', actionButtonRefs.current.get(account.id) || event.currentTarget);
                        }}
                        className="btn-secondary !normal-case !font-medium !tracking-normal min-h-12 min-w-0 flex-1 whitespace-normal leading-tight text-xs sm:text-sm"
                      >
                        {details.account.accountstatus === 'under_review' ? 'Enable account' : 'Set under review'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(event) => {
                        const account = details.account;
                        setDetails(null);
                        openStatus(account, account.accountstatus === 'suspended' ? 'active' : 'suspended', actionButtonRefs.current.get(account.id) || event.currentTarget);
                      }}
                      className={`min-h-12 min-w-0 flex-1 whitespace-normal leading-tight rounded-[var(--radius-md)] border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] sm:text-sm ${
                        details.account.accountstatus === 'suspended'
                          ? 'border-[var(--color-success-border)] text-[var(--color-success)] hover:bg-[var(--color-success-bg)]'
                          : 'border-[var(--color-danger-border)] text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]'
                      }`}
                    >
                      {details.account.accountstatus === 'suspended' ? 'Lift disable' : 'Disable account'}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setDetails(null)} className="btn-secondary min-h-12">Close</button>
                )}
              </AccountDialogFooter>
            </>
          )}
        </DialogFrame>
      )}

      {resetAccount && (
        <DialogFrame
          onClose={() => { if (!submitting) { setResetAccount(null); setModalError(''); } }}
          labelledBy="reset-confirm-title"
          returnFocusRef={resetReturnFocusRef}
          structured
          lockBodyScroll
          closeOnBackdrop
        >
          <AccountDialogHeader
            titleId="reset-confirm-title"
            title={resetAction === 'reset_password' ? 'Send a password reset email?' : 'Reset the owner PIN?'}
            onClose={() => { if (!submitting) { setResetAccount(null); setModalError(''); } }}
          />
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <div className="inline-flex h-[52px] w-[52px] items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
              {resetAction === 'reset_password' ? <Mail className="h-5 w-5" aria-hidden="true" /> : <Shield className="h-5 w-5" aria-hidden="true" />}
            </div>
            <AccountUserBlock account={resetAccount} />
            <p className="ui-modal-body">
              {resetAction === 'reset_password'
                ? 'The account holder will receive a reset link by email.'
                : 'The owner will need to create a new PIN the next time they sign in.'}
            </p>
            {modalError && <p role="alert" className="rounded-[var(--radius-sm)] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-2 ui-feedback-error">{modalError}</p>}
          </div>
          <AccountDialogFooter>
            <button
              type="button"
              disabled={submitting}
              onClick={() => { setResetAccount(null); setModalError(''); }}
              className="btn-secondary min-h-12"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void confirmReset()}
              className="btn-primary min-h-12 gap-2 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {resetAction === 'reset_password' ? 'Send reset email' : 'Reset PIN'}
            </button>
          </AccountDialogFooter>
        </DialogFrame>
      )}
      {deleteTarget && (
        <DialogFrame
          onClose={() => {
            if (!submitting) {
              setDeleteTarget(null);
              setDeleteReason('');
              setDeleteReasonError('');
              setModalError('');
            }
          }}
          labelledBy="soft-delete-title"
          lockBodyScroll
          closeOnBackdrop
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="soft-delete-title" className="ui-modal-title">
                {deleteTarget.deletionrequeststatus === 'pending'
                  ? `Process deletion for ${deleteTarget.name}?`
                  : `Delete ${deleteTarget.name}?`}
              </h2>
              <p className="mt-1 ui-card-body text-xs">{deleteTarget.email}</p>
            </div>
          </div>
          <p className="mt-3 ui-modal-body">
            This account will be deactivated immediately and stored in <strong>Deleted Accounts</strong> for <strong>30 days</strong>. You can restore it anytime within those 30 days before permanent removal.
          </p>
          {['beach_owner', 'beach_manager'].includes(deleteTarget.role) && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              Their linked beach listing{deleteTarget.beach_names.length > 0 ? ` (${deleteTarget.beach_names.join(', ')})` : ''} will be hidden from public pages and the map while deleted, and restored automatically if you restore the account.
            </p>
          )}
          <label className="mt-4 block ui-label">
            Reason (optional)
            <textarea
              value={deleteReason}
              maxLength={500}
              rows={3}
              placeholder="Add an optional note or reason for deleting this account..."
              onChange={(event) => {
                setDeleteReason(event.target.value);
                setDeleteReasonError('');
              }}
              className="mt-1.5 ui-field min-h-[76px] resize-y font-normal"
            />
            <span className="mt-1 flex justify-between ui-feedback text-[var(--color-text-secondary)]">
              <span className="text-[var(--color-danger)]">{deleteReasonError}</span>
              <span>{deleteReason.length} / 500</span>
            </span>
          </label>
          {modalError && <p role="alert" className="mt-3 rounded-lg px-3 py-2 ui-feedback-error">{modalError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteReason('');
                setDeleteReasonError('');
                setModalError('');
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitSoftDelete()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete (30-day archive)
            </button>
          </div>
        </DialogFrame>
      )}

      {restoreTarget && (
        <DialogFrame
          onClose={() => {
            if (!submitting) {
              setRestoreTarget(null);
              setModalError('');
            }
          }}
          labelledBy="restore-account-title"
          lockBodyScroll
          closeOnBackdrop
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-teal-50 text-brand-teal-700 dark:bg-brand-teal-950/60 dark:text-brand-teal-300">
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="restore-account-title" className="ui-modal-title">Restore {restoreTarget.name}?</h2>
              <p className="mt-1 ui-card-body text-xs">{restoreTarget.email}</p>
            </div>
          </div>
          <p className="mt-3 ui-modal-body">
            This will restore the account back to <strong>Active</strong> so the user can sign in again and receive a restoration notification.
            {['beach_owner', 'beach_manager'].includes(restoreTarget.role)
              ? ' Their linked beach listing will also be restored.'
              : ''}
          </p>
          {modalError && <p role="alert" className="mt-3 rounded-lg px-3 py-2 ui-feedback-error">{modalError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setRestoreTarget(null);
                setModalError('');
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitRestoreAccount()}
              className="btn-primary gap-2 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Restore account
            </button>
          </div>
        </DialogFrame>
      )}

      {permanentDeleteTarget && (
        <DialogFrame
          onClose={() => {
            if (!submitting) {
              setPermanentDeleteTarget(null);
              setPermanentDeleteConfirm('');
              setModalError('');
            }
          }}
          labelledBy="permanent-delete-title"
          lockBodyScroll
          closeOnBackdrop
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="permanent-delete-title" className="ui-modal-title">Permanently delete {permanentDeleteTarget.name}?</h2>
              <p className="mt-1 ui-card-body text-xs">{permanentDeleteTarget.email}</p>
            </div>
          </div>
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            This action is <strong>permanent and cannot be undone</strong>. The account, login credentials, reviews, notifications
            {['beach_owner', 'beach_manager'].includes(permanentDeleteTarget.role)
              ? ', and linked beach listing data'
              : ''}{' '}
            will be permanently erased.
          </p>
          <label className="mt-4 block ui-label">
            Type <span className="font-mono font-bold text-rose-700 dark:text-rose-300">DELETE</span> to confirm
            <input
              type="text"
              value={permanentDeleteConfirm}
              onChange={(event) => setPermanentDeleteConfirm(event.target.value)}
              placeholder="DELETE"
              className="mt-1.5 ui-field font-mono font-normal"
            />
          </label>
          {modalError && <p role="alert" className="mt-3 rounded-lg px-3 py-2 ui-feedback-error">{modalError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setPermanentDeleteTarget(null);
                setPermanentDeleteConfirm('');
                setModalError('');
              }}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || permanentDeleteConfirm.trim().toUpperCase() !== 'DELETE'}
              onClick={() => void submitPermanentDelete()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete permanently
            </button>
          </div>
        </DialogFrame>
      )}

      {cancelRequestTarget && (
        <DialogFrame
          onClose={() => {
            if (!submitting) {
              setCancelRequestTarget(null);
              setModalError('');
            }
          }}
          labelledBy="cancel-request-title"
          lockBodyScroll
          closeOnBackdrop
        >
          <h2 id="cancel-request-title" className="ui-modal-title">
            Cancel deletion request for {cancelRequestTarget.name}?
          </h2>
          <p className="mt-2 ui-modal-body">
            This will cancel their pending 7-day account deletion request, keep their account active, and send them a notification.
          </p>
          {modalError && <p role="alert" className="mt-3 rounded-lg px-3 py-2 ui-feedback-error">{modalError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setCancelRequestTarget(null);
                setModalError('');
              }}
              className="btn-secondary"
            >
              Close
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitCancelDeletionRequest()}
              className="btn-primary gap-2 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Cancel deletion request
            </button>
          </div>
        </DialogFrame>
      )}

      {createAccountOpen && (
        <DialogFrame
          onClose={() => {
            if (!submitting) {
              setCreateAccountOpen(false);
              setCreateAccountError('');
              setCreateAccountSuccess('');
            }
          }}
          labelledBy="create-account-title"
          lockBodyScroll
          closeOnBackdrop
        >
          <h2 id="create-account-title" className="ui-modal-title">
            Create account
          </h2>
          <p className="mt-1 ui-modal-body">
            The account holder will receive secure setup instructions by email.
          </p>
          <form onSubmit={(event) => void submitCreateAccount(event)} className="mt-5 space-y-4">
            <label className="ui-label">
              Full name
              <input
                type="text"
                required
                maxLength={100}
                autoComplete="name"
                value={createAccountName}
                onChange={(event) => setCreateAccountName(event.target.value)}
                className="mt-1.5 ui-field font-normal"
              />
            </label>
            <label className="ui-label">
              Email address
              <input
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={createAccountEmail}
                onChange={(event) => setCreateAccountEmail(event.target.value)}
                className="mt-1.5 ui-field font-normal"
              />
            </label>
            <label className="ui-label">
              Account type
              <select
                value={createAccountRole}
                onChange={(event) => setCreateAccountRole(event.target.value as 'user' | 'beach_owner')}
                className="mt-1.5 ui-field font-normal"
              >
                <option value="user">User</option>
                <option value="beach_owner">Beach Owner</option>
              </select>
            </label>
            {createAccountError && <p role="alert" className="rounded-lg px-3 py-2 ui-feedback-error">{createAccountError}</p>}
            {createAccountSuccess && <p role="status" className="rounded-lg px-3 py-2 ui-feedback-success">{createAccountSuccess}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setCreateAccountOpen(false);
                  setCreateAccountError('');
                  setCreateAccountSuccess('');
                }}
                className="btn-secondary"
              >
                {createAccountSuccess ? 'Close' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting || Boolean(createAccountSuccess)}
                className="btn-primary gap-2 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Create
              </button>
            </div>
          </form>
        </DialogFrame>
      )}
    </div>
  );
}

function ActionItem({
  icon,
  label,
  onClick,
  danger = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--field-focus)] cursor-pointer ${
        danger
          ? 'text-[var(--color-danger)] hover:bg-rose-50 dark:hover:bg-rose-950/40'
          : 'text-[var(--color-text)] hover:bg-[var(--color-bg)]'
      }`}
    >
      {React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: 'h-3.5 w-3.5 shrink-0' })}
      <span className="truncate">{label}</span>
      <ChevronDown className="ml-auto h-3 w-3 shrink-0 -rotate-90" />
    </button>
  );
}
