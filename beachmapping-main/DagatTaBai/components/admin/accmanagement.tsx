'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  if (status === 'active') return 'bg-brand-teal-50 text-brand-teal-700 dark:bg-brand-teal-900/40 dark:text-brand-teal-300';
  if (status === 'under_review') return 'bg-brand-sun-50 text-brand-navy-700 dark:bg-brand-navy-900/50 dark:text-brand-sun-300';
  return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300';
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
}: {
  children: React.ReactNode;
  onClose: () => void;
  initialFocus?: React.RefObject<HTMLElement | null>;
  labelledBy: string;
  lockBodyScroll?: boolean;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  bottomSheet?: boolean;
  closeOnBackdrop?: boolean;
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
      className={`fixed inset-0 z-[120] flex bg-slate-950/60 backdrop-blur-sm ${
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
        className={`ui-modal max-h-[90dvh] min-w-0 w-full max-w-[calc(100vw-2rem)] overflow-x-hidden overflow-y-auto p-5 sm:p-6 shadow-2xl ${
          bottomSheet
            ? 'max-w-[440px] rounded-t-3xl sm:rounded-2xl'
            : 'max-w-md rounded-2xl'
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
  const statusInitialDraftRef = useRef({ reason: '', reasonType: '', date: '', note: '' });
  const statusSuccessTimeoutRef = useRef<number | null>(null);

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

  useEffect(() => () => {
    if (statusSuccessTimeoutRef.current !== null) window.clearTimeout(statusSuccessTimeoutRef.current);
  }, []);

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

  const openStatus = (account: AccountRow, next: AccountStatus) => {
    statusReturnFocusRef.current = actionButtonRefs.current.get(account.id) || null;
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
    if (statusSuccessTimeoutRef.current !== null) {
      window.clearTimeout(statusSuccessTimeoutRef.current);
      statusSuccessTimeoutRef.current = null;
    }
    setStatusAccount(null);
    setCalendarOpen(false);
    setModalError('');
    setModalSuccess('');
  };

  const discardStatusChanges = () => {
    if (submitting) return;
    if (statusSuccessTimeoutRef.current !== null) {
      window.clearTimeout(statusSuccessTimeoutRef.current);
      statusSuccessTimeoutRef.current = null;
    }
    setShowDiscardConfirmation(false);
    setStatusAccount(null);
    setCalendarOpen(false);
    setModalError('');
    setModalSuccess('');
  };

  const selectSuspensionDate = (value: string) => {
    setSuspendDate(value);
    setSuspendDateError('');
    const tomorrow = addLocalDays(new Date(), 1);
    const daysFromToday = localDayOffset(value);
    setSuspendDuration([1, 3, 7, 30].includes(daysFromToday) ? String(daysFromToday) as '1' | '3' | '7' | '30' : null);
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
      setModalSuccess(editingSuspensionReason ? 'Disable details updated.' : targetStatus === 'suspended' ? 'Account disabled.' : targetStatus === 'active' ? 'Account enabled.' : 'Account set under review.');
      if (targetStatus === 'suspended' && !editingSuspensionReason) {
        setNotice(suspendDuration === 'indefinite'
          ? 'Account disabled until you enable it.'
          : `Account disabled until ${dateFromInput(suspendDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}.`);
      }
      statusSuccessTimeoutRef.current = window.setTimeout(() => {
        statusSuccessTimeoutRef.current = null;
        setStatusAccount(null);
        setModalError('');
        setModalSuccess('');
      }, 1000);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setModalError(safeStatusErrors.has(message) ? message : ADMIN_MESSAGES.serverError);
    } finally {
      setSubmitting(false);
    }
  };

  const openDetails = async (account: AccountRow) => {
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
      setModalSuccess(data.message || (resetAction === 'reset_password' ? 'Password reset email sent.' : 'PIN reset.'));
      setReloadToken((current) => current + 1);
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">User Management</h1>
          <p className="mt-1 text-[length:var(--font-body)] text-[var(--color-text)]">Review and manage visitor and beach owner accounts.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateAccountOpen(true);
            setCreateAccountError('');
            setCreateAccountSuccess('');
          }}
          className="btn-primary gap-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Account
        </button>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap w-fit max-w-full gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1" role="tablist" aria-label="Account category">
          {([
            { role: 'users', label: 'Users' },
            { role: 'beach_owner', label: 'Beach Owners' },
            { role: 'deletion_requests', label: 'Deletion Requests' },
            { role: 'deleted', label: 'Deleted Accounts' },
          ] as const).map((tab) => {
            const count = result?.roleCounts?.[tab.role];
            const highlightBadge =
              tab.role === 'deletion_requests' && typeof count === 'number' && count > 0
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 px-1.5 py-0.5 rounded-full'
                : tab.role === 'deleted' && typeof count === 'number' && count > 0
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 px-1.5 py-0.5 rounded-full'
                  : 'opacity-75';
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
                className={`min-h-10 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  roleTab === tab.role
                    ? 'bg-[var(--color-bg)] text-[var(--color-title)] border border-[var(--field-focus)]'
                    : 'border border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
                }`}
              >
                {tab.label}
                <span className={`ml-2 text-xs ${highlightBadge}`}>{count ?? '...'}</span>
              </button>
            );
          })}
        </div>
        <span className="ui-feedback text-[var(--color-text-secondary)]">
          {roleTab === 'users'
            ? 'Users and other non-owner roles'
            : roleTab === 'beach_owner'
              ? 'Beach owners'
              : roleTab === 'deletion_requests'
                ? '7-day user deletion requests'
                : '30-day recovery archive'} · {result?.counts?.all ?? '...'} matching
        </span>
      </div>

      <div className="ui-surface overflow-hidden">
        <div className="space-y-4 border-b border-[var(--color-border)] p-4">
          <div className="max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]" />
              <input
                type="search"
                value={search}
                maxLength={60}
                onChange={(event) => updateSearch(event.target.value)}
                placeholder={
                  roleTab === 'users'
                    ? 'Search users by name or email...'
                    : roleTab === 'beach_owner'
                      ? 'Search owners by name, email or beach...'
                      : roleTab === 'deletion_requests'
                        ? 'Search deletion requests by name, email or beach...'
                        : 'Search deleted accounts by name, email or beach...'
                }
                aria-label={
                  roleTab === 'users'
                    ? 'Search users'
                    : roleTab === 'beach_owner'
                      ? 'Search beach owners'
                      : roleTab === 'deletion_requests'
                        ? 'Search deletion requests'
                        : 'Search deleted accounts'
                }
                aria-invalid={Boolean(searchError)}
                className="ui-field !pl-10"
              />
            </div>
            {searchError && <p className="mt-1.5 rounded-lg px-3 py-1.5 ui-feedback-error" role="alert">{searchError}</p>}
          </div>
          {roleTab === 'users' || roleTab === 'beach_owner' ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by account status">
              {statusOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(option.value);
                    setPage(1);
                  }}
                  className={`min-h-10 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === option.value
                      ? 'border-[var(--field-focus)] bg-[var(--color-bg)] text-[var(--color-title)]'
                      : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--field-focus)]'
                  }`}
                >
                  {option.label} <span className="ml-1 opacity-75">{result?.counts?.[option.value] ?? '...'}</span>
                </button>
              ))}
            </div>
          ) : roleTab === 'deletion_requests' ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                User account deletion requests are processed over <strong>7 days</strong> and the user is notified while on process. You can process a deletion early (moves to the 30-day Deleted Accounts archive) or cancel the request.
              </p>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              <Trash2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                Deleted user and beach owner accounts are stored here for <strong>30 days</strong> before automatic permanent removal. Restoring a beach owner also restores their linked beach listing.
              </p>
            </div>
          )}
        </div>

        <div className={`overflow-x-auto ${openMenuId ? 'min-h-[340px]' : ''}`}>
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
              <tr>
                <th className="px-4 py-3.5 sm:px-5">Account</th>
                <th className="px-4 py-3.5 sm:px-5">
                  {roleTab === 'deletion_requests' || roleTab === 'deleted' ? 'Role & Beach' : 'Role'}
                </th>
                {roleTab === 'beach_owner' && <th className="px-4 py-3.5 sm:px-5">Beach</th>}
                <th className="px-4 py-3.5 sm:px-5">
                  {roleTab === 'deletion_requests'
                    ? '7-Day Schedule'
                    : roleTab === 'deleted'
                      ? '30-Day Retention'
                      : 'Joined'}
                </th>
                <th className="px-4 py-3.5 sm:px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text)]">
              {loading ? (
                Array.from({ length: 4 }, (_, idx) => (
                  <tr key={idx}>
                    <td className="px-4 py-4 sm:px-5"><div className="skeleton h-4 w-36" /></td>
                    <td className="px-4 py-4 sm:px-5"><div className="skeleton h-4 w-20" /></td>
                    {roleTab === 'beach_owner' && <td className="px-4 py-4 sm:px-5"><div className="skeleton h-4 w-28" /></td>}
                    <td className="px-4 py-4 sm:px-5"><div className="skeleton h-4 w-24" /></td>
                    <td className="px-4 py-4 sm:px-5 text-right"><div className="skeleton ml-auto h-9 w-16" /></td>
                  </tr>
                ))
              ) : loadError ? (
                <tr><td colSpan={roleTab === 'beach_owner' ? 5 : 4} className="py-12 text-center text-[var(--color-danger)]">{loadError}</td></tr>
              ) : !result?.accounts.length ? (
                <tr>
                  <td colSpan={roleTab === 'beach_owner' ? 5 : 4} className="py-12 text-center text-[var(--color-text-secondary)]">
                    {roleTab === 'deletion_requests'
                      ? 'No pending user deletion requests.'
                      : roleTab === 'deleted'
                        ? 'No deleted accounts in the 30-day recovery archive.'
                        : 'No accounts found.'}
                  </td>
                </tr>
              ) : result.accounts.map((account, rowIndex) => {
                const disabled = account.id === result.currentAdminId;
                const isAdmin = account.role === 'admin';
                const canManageStatus = !disabled && !isAdmin && ['user', 'beach_owner', 'beach_manager'].includes(account.role);
                const openMenuUpward = result.accounts.length >= 3 && rowIndex >= result.accounts.length - 2;
                const endPreview = account.accountstatus === 'suspended'
                  ? account.suspendeduntil ? `Until ${formatDate(account.suspendeduntil)}` : 'Until further notice'
                  : '';
                const isDeletedTab = roleTab === 'deleted';
                const isDeletionRequestTab = roleTab === 'deletion_requests';

                return (
                  <tr key={account.id} className="align-top hover:bg-[var(--color-bg)]">
                    <td className="px-4 py-4 sm:px-5">
                      <div className="ui-card-title text-sm">{account.name}</div>
                      <div className="mt-0.5 ui-card-body text-xs">{account.email}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {isDeletedTab ? (
                          <>
                            <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-1 ui-feedback text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                              Deleted
                            </span>
                            <span className="inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 ui-feedback text-[var(--color-text-secondary)]">
                              {account.deletesource === 'user_request' ? 'User request' : 'Admin deleted'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className={`inline-flex rounded-full px-2.5 py-1 ui-feedback ${statusStyle(account.accountstatus)}`}>
                              {statusLabels[account.accountstatus]}
                            </span>
                            {account.deletionrequeststatus === 'pending' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 ui-feedback text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                Deletion on process · {account.days_until_scheduled_deletion ?? 7}d left
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {isDeletedTab && (
                        <div className="mt-1.5 max-w-sm ui-feedback text-[var(--color-text-secondary)]">
                          {account.deletereason && (
                            <p className="truncate text-[var(--color-text)]" title={account.deletereason}>
                              {account.deletereason}
                            </p>
                          )}
                          <p>
                            Deleted by {account.deleted_by_name || 'Administrator'} on {formatDate(account.deletedat)}
                          </p>
                        </div>
                      )}

                      {isDeletionRequestTab && account.deletionrequestreason && (
                        <div className="mt-1.5 max-w-sm ui-feedback text-[var(--color-text-secondary)]">
                          <p className="truncate text-[var(--color-text)]" title={account.deletionrequestreason}>
                            Reason: {account.deletionrequestreason}
                          </p>
                        </div>
                      )}

                      {!isDeletedTab && account.accountstatus === 'suspended' && (
                        <div className="mt-1 max-w-xs ui-feedback text-[var(--color-danger)]">
                          <p className="truncate" title={account.statusreason || ''}>{account.statusreason || 'No reason provided'}</p>
                          <p className="text-[var(--color-text-secondary)]">
                            {account.statusreasontype || 'Other'} · {endPreview} · by {account.status_changed_by_name || 'Administrator'} on {formatDate(account.statuschangedat)}
                          </p>
                        </div>
                      )}
                      {!isDeletedTab && account.accountstatus === 'under_review' && account.statusreason && (
                        <div className="mt-1 max-w-xs truncate ui-feedback text-[var(--color-title)]" title={account.statusreason}>
                          Internal note: {account.statusreason}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-4 sm:px-5">
                      <span className="inline-flex rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 ui-feedback text-[var(--color-title)]">
                        {formatRole(account.role)}
                      </span>
                      {(isDeletionRequestTab || isDeletedTab) && account.beach_names.length > 0 && (
                        <p className="mt-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
                          Beach: <span className="text-[var(--color-title)]">{account.beach_names.join(', ')}</span>
                        </p>
                      )}
                    </td>

                    {roleTab === 'beach_owner' && (
                      <td className="px-4 py-4 sm:px-5 font-medium">
                        {account.beach_names.join(', ') || 'No beach linked'}
                      </td>
                    )}

                    <td className="whitespace-nowrap px-4 py-4 sm:px-5 ui-card-body">
                      {isDeletionRequestTab ? (
                        <div className="space-y-1 text-xs">
                          <div className="font-semibold text-amber-700 dark:text-amber-300">
                            {account.days_until_scheduled_deletion ?? 0} {(account.days_until_scheduled_deletion ?? 0) === 1 ? 'day' : 'days'} remaining
                          </div>
                          <div className="text-[var(--color-text-secondary)]">
                            Requested: {formatDate(account.deletionrequestedat)}
                          </div>
                          <div className="text-[var(--color-text-secondary)]">
                            Scheduled: {formatDate(account.deletionscheduledfor)}
                          </div>
                        </div>
                      ) : isDeletedTab ? (
                        <div className="space-y-1 text-xs">
                          <div className="font-semibold text-rose-700 dark:text-rose-300">
                            {account.days_until_purge ?? 0} {(account.days_until_purge ?? 0) === 1 ? 'day' : 'days'} left to restore
                          </div>
                          <div className="text-[var(--color-text-secondary)]">
                            Purges on {formatDate(account.purgeafter)}
                          </div>
                        </div>
                      ) : (
                        formatDate(account.joined)
                      )}
                    </td>

                    <td className="px-4 py-4 sm:px-5 text-right">
                      {isDeletedTab ? (
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRestoreTarget(account);
                              setModalError('');
                              setModalSuccess('');
                            }}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-brand-teal-600/30 bg-brand-teal-50 px-3 py-1.5 text-xs font-semibold text-brand-teal-700 hover:bg-brand-teal-100 dark:bg-brand-teal-950/50 dark:text-brand-teal-300 dark:hover:bg-brand-teal-900/50 cursor-pointer"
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
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Purge
                          </button>
                          <button
                            type="button"
                            onClick={() => void openDetails(account)}
                            aria-label={`View details for ${account.name}`}
                            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] hover:border-[var(--field-focus)] cursor-pointer"
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : isDeletionRequestTab ? (
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openSoftDeleteModal(account)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer"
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
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-title)] hover:border-[var(--field-focus)] cursor-pointer"
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void openDetails(account)}
                            aria-label={`View details for ${account.name}`}
                            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] hover:border-[var(--field-focus)] cursor-pointer"
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <div className="relative inline-block text-left">
                          <button
                            type="button"
                            ref={(element) => {
                              if (element) actionButtonRefs.current.set(account.id, element);
                              else actionButtonRefs.current.delete(account.id);
                            }}
                            aria-label={`Actions for ${account.name}`}
                            aria-expanded={openMenuId === account.id}
                            onClick={() => setOpenMenuId(openMenuId === account.id ? null : account.id)}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] hover:border-[var(--field-focus)] cursor-pointer"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                          {openMenuId === account.id && (
                            <div className={`absolute right-0 z-30 w-52 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-xl ${openMenuUpward ? 'bottom-full mb-1' : 'mt-1'}`}>
                              <ActionItem icon={<Eye />} label="View" onClick={() => void openDetails(account)} />
                              {disabled && <p className="px-2.5 py-2 text-left ui-feedback text-[var(--color-text-secondary)]">You cannot change your own account status.</p>}
                              {canManageStatus && account.accountstatus === 'active' && <ActionItem icon={<Clock />} label="Set under review" onClick={() => openStatus(account, 'under_review')} />}
                              {canManageStatus && ['active', 'under_review'].includes(account.accountstatus) && <ActionItem icon={<Shield />} label="Disable" onClick={() => openStatus(account, 'suspended')} />}
                              {canManageStatus && account.accountstatus === 'suspended' && <ActionItem icon={<Shield />} label="Edit reason" onClick={() => openStatus(account, 'suspended')} />}
                              {canManageStatus && ['under_review', 'suspended'].includes(account.accountstatus) && <ActionItem icon={<Shield />} label="Enable" onClick={() => openStatus(account, 'active')} />}
                              {!disabled && account.role === 'user' && <ActionItem icon={<Mail />} label="Reset password" onClick={() => { setOpenMenuId(null); setResetAction('reset_password'); setResetAccount(account); setModalError(''); setModalSuccess(''); }} />}
                              {!disabled && account.role === 'beach_owner' && <ActionItem icon={<Shield />} label="Reset PIN" onClick={() => { setOpenMenuId(null); setResetAction('reset_pin'); setResetAccount(account); setModalError(''); setModalSuccess(''); }} />}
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
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--color-border)] px-4 py-3">
          <span className="ui-feedback text-[var(--color-text-secondary)]">
            Page {page} of {Math.max(1, Math.ceil((result?.total || 0) / 10))}
          </span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} className="btn-secondary min-h-11 min-w-11 !px-0 disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" disabled={loading || page >= Math.ceil((result?.total || 0) / 10)} onClick={() => setPage(page + 1)} className="btn-secondary min-h-11 min-w-11 !px-0 disabled:opacity-40" aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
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
        >
          <h2 id="account-status-title" className="ui-modal-title">
            {targetStatus === 'suspended'
              ? editingSuspensionReason ? `Edit disable reason` : 'Disable this account'
              : targetStatus === 'under_review' ? `Set under review: ${statusAccount.name}` : `Enable ${statusAccount.name}`}
          </h2>
          {targetStatus === 'suspended' && <p className="mt-1 ui-modal-body">For how long? The user is signed out right away.</p>}
          <div className="mt-2">
            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 ui-feedback text-[var(--color-title)]">
              {formatRole(statusAccount.role)}
            </span>
            <p className="mt-1 ui-card-body">{statusAccount.email}</p>
          </div>
          {targetStatus === 'suspended' ? (
            <div className="mt-5 space-y-4">
              <section aria-labelledby="suspension-duration-label">
                <h3 id="suspension-duration-label" className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">Duration</h3>
                <div className="mt-2 grid grid-cols-5 gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-1" role="group" aria-label="Suspension duration">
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
                      className={`min-h-11 rounded-lg px-1 text-xs font-semibold transition-colors cursor-pointer ${
                        suspendDuration === option.value
                          ? 'border border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] shadow-xs'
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
                  <h3 id="suspension-ends-label" className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">Ends on</h3>
                  <button
                    ref={calendarTriggerRef}
                    type="button"
                    aria-expanded={calendarOpen}
                    onClick={() => {
                      if (!calendarOpen && suspendDate) setCalendarMonth(dateFromInput(suspendDate));
                      setCalendarOpen((open) => !open);
                    }}
                    className="min-h-11 px-2 text-xs font-semibold text-[var(--color-title)] underline underline-offset-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      {calendarOpen ? 'Close calendar' : 'Open full calendar'}
                    </span>
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-7 gap-1" role="group" aria-label="Choose an end date">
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
                        className={`flex min-h-[54px] min-w-0 flex-col items-center justify-center rounded-xl px-0.5 text-xs font-semibold border cursor-pointer ${
                          selected
                            ? 'border-[var(--field-focus)] bg-[var(--color-bg)] text-[var(--color-title)] ring-2 ring-brand-teal-600/25 dark:ring-brand-teal-400/25'
                            : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:bg-[var(--color-surface)]'
                        }`}
                      >
                        <span className="text-[11px] font-medium opacity-80">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                        <span className="mt-0.5 text-sm">{date.getDate()}</span>
                      </button>
                    );
                  })}
                </div>
                {calendarOpen && (
                  <div className="mt-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 shadow-sm">
                    <div className="mb-3 flex items-center justify-between">
                      <button
                        type="button"
                        disabled={!canGoToPreviousMonth}
                        onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
                        aria-label="Previous month"
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--color-text)] hover:bg-[var(--color-surface)] disabled:opacity-40 cursor-pointer"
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
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--color-text)] hover:bg-[var(--color-surface)] disabled:opacity-40 cursor-pointer"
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
                            className={`min-h-10 rounded-lg text-xs font-semibold border disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer ${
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
                {suspendDateError && <p role="alert" className="mt-1.5 rounded-lg px-3 py-2 ui-feedback-error">{suspendDateError}</p>}
              </section>

              <label className="ui-label">
                Reason type <span className="text-[var(--color-danger)]">*</span>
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
                  className="mt-1.5 ui-field"
                >
                  <option value="">Choose a reason type</option>
                  {SUSPENSION_REASON_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                {reasonTypeError && <span id="suspension-reason-type-error" role="alert" className="mt-1.5 block rounded-lg px-3 py-2 ui-feedback-error">{reasonTypeError}</span>}
              </label>
              <label className="ui-label">
                Reason (shown to the user) <span className="text-[var(--color-danger)]">*</span>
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
                  <span className={reasonError ? 'text-[var(--color-danger)]' : ''}>{reasonError}</span>
                  <span className="shrink-0">{reason.length} / 500</span>
                </span>
              </label>
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                <p className="ui-card-title text-sm">
                  {suspendDuration === 'indefinite'
                    ? 'Disabled until you enable it'
                    : suspendDate ? `Back on ${formatLongDate(suspendDate)}` : 'Choose an end date'}
                </p>
                <p className="mt-1 ui-card-body">
                  {suspendDuration === 'indefinite'
                    ? 'Access returns when you enable the account.'
                    : suspendDate
                      ? `${localDayOffset(suspendDate)} ${localDayOffset(suspendDate) === 1 ? 'day' : 'days'} from today. Access returns automatically.`
                      : 'Select an end date to continue.'}
                </p>
              </div>
              {['beach_owner', 'beach_manager'].includes(statusAccount.role) && (
                <p className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 ui-card-body">
                  Their beach listing will be hidden from the public pages and the map until the account is enabled. Nothing is deleted.
                </p>
              )}
            </div>
          ) : (
            <label className="mt-4 ui-label">
              {targetStatus === 'under_review' ? 'Optional internal note' : 'Optional note'}
              <textarea value={internalNote} maxLength={500} onChange={(event) => setInternalNote(event.target.value)} className="mt-1.5 ui-field min-h-20" />
              {internalNote && !validateSafeText(internalNote, { max: 500 }).ok && <span className="mt-1.5 block rounded-lg px-3 py-2 ui-feedback-error">{SAFE_TEXT_MESSAGES.invalid}</span>}
              <span className="mt-1 block text-right ui-feedback text-[var(--color-text-secondary)]">{internalNote.length}/500</span>
            </label>
          )}
          {modalError && <p role="alert" className="mt-3 rounded-lg px-3 py-2 ui-feedback-error">{modalError}</p>}
          {modalSuccess && <p role="status" className="mt-3 rounded-lg px-3 py-2 ui-feedback-success">{modalSuccess}</p>}
          <div className={`mt-5 ${targetStatus === 'suspended' ? 'space-y-2' : 'flex justify-end gap-2'}`}>
            {targetStatus === 'suspended' && (
              <button
                type="button"
                disabled={submitting || Boolean(modalSuccess) || !reasonType || !reasonValidation.ok || !suspensionDateValid}
                onClick={() => void submitStatus()}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 py-3 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingSuspensionReason ? 'Save changes' : 'Disable account'}
              </button>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={closeStatus}
              className={targetStatus === 'suspended'
                ? 'btn-secondary mx-auto block min-w-32'
                : 'btn-secondary disabled:opacity-50'}
            >
              {modalSuccess ? 'Close' : 'Cancel'}
            </button>
            {targetStatus !== 'suspended' && (
              <button
                type="button"
                disabled={submitting || Boolean(modalSuccess) || Boolean(internalNote && !validateSafeText(internalNote, { max: 500 }).ok)}
                onClick={() => void submitStatus()}
                className="btn-primary gap-2 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {targetStatus === 'under_review' ? 'Set under review' : 'Enable account'}
              </button>
            )}
          </div>
          {showDiscardConfirmation && (
            <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/50 p-4">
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
                  <button type="button" onClick={discardStatusChanges} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-4 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 cursor-pointer">Discard</button>
                </div>
              </div>
            </div>
          )}
        </DialogFrame>
      )}

      {(details || loadingDetails) && (
        <DialogFrame onClose={() => setDetails(null)} labelledBy="account-details-title">
          {loadingDetails ? <Loader2 className="mx-auto h-7 w-7 animate-spin text-[var(--color-title)]" /> : details && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="account-details-title" className="ui-modal-title">{details.account.name}</h2>
                  <p className="mt-1 ui-card-body">{details.account.email}</p>
                </div>
                <button type="button" onClick={() => setDetails(null)} aria-label="Close details" className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] cursor-pointer"><X className="h-4 w-4" /></button>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 ui-feedback text-[var(--color-title)]">{formatRole(details.account.role)}</span>
                {details.account.deletedat ? (
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 ui-feedback text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    Deleted · {details.account.days_until_purge ?? 0}d left to restore
                  </span>
                ) : (
                  <span className={`rounded-full px-2.5 py-1 ui-feedback ${statusStyle(details.account.accountstatus)}`}>{statusLabels[details.account.accountstatus]}</span>
                )}
                {details.account.deletionrequeststatus === 'pending' && !details.account.deletedat && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 ui-feedback text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Deletion on process · {details.account.days_until_scheduled_deletion ?? 7}d left
                  </span>
                )}
              </div>
              {details.account.deletedat && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200 space-y-1">
                  <p className="font-semibold">30-Day Deleted Account Retention</p>
                  <p>Deleted on {formatDate(details.account.deletedat)} · Permanent purge on {formatDate(details.account.purgeafter)}</p>
                  {details.account.deletereason && <p>Reason: {details.account.deletereason}</p>}
                </div>
              )}
              {details.account.deletionrequeststatus === 'pending' && !details.account.deletedat && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 space-y-1">
                  <p className="font-semibold">7-Day User Deletion Request On Process</p>
                  <p>Requested on {formatDate(details.account.deletionrequestedat)} · Scheduled for {formatDate(details.account.deletionscheduledfor)}</p>
                  {details.account.deletionrequestreason && <p>User reason: {details.account.deletionrequestreason}</p>}
                </div>
              )}
              <dl className="mt-4 space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 ui-card-body">
                {details.account.beach_names?.length > 0 && <div><dt className="ui-label text-[var(--color-text-secondary)]">Linked beach</dt><dd className="mt-1 text-[var(--color-title)]">{details.account.beach_names.join(', ')}</dd></div>}
                {details.account.statusreasontype && <div><dt className="ui-label text-[var(--color-text-secondary)]">Reason type</dt><dd className="mt-1 text-[var(--color-title)]">{details.account.statusreasontype}</dd></div>}
                <div><dt className="ui-label text-[var(--color-text-secondary)]">Reason</dt><dd className="mt-1 whitespace-pre-wrap text-[var(--color-title)]">{details.account.statusreason || 'No reason recorded.'}</dd></div>
                {details.account.accountstatus === 'suspended' && !details.account.deletedat && <div><dt className="ui-label text-[var(--color-text-secondary)]">Disabled until</dt><dd className="mt-1 text-[var(--color-title)]">{formatDate(details.account.suspendeduntil)}</dd></div>}
                <div><dt className="ui-label text-[var(--color-text-secondary)]">Changed by</dt><dd className="mt-1 text-[var(--color-title)]">{details.changedby?.fullname || details.changedby?.email || 'System'}</dd></div>
                <div><dt className="ui-label text-[var(--color-text-secondary)]">Changed at</dt><dd className="mt-1 text-[var(--color-title)]">{formatDate(details.account.statuschangedat)}</dd></div>
              </dl>
              <h3 className="mt-5 ui-label uppercase tracking-wide text-[var(--color-text-secondary)]">History</h3>
              <div className="mt-2 max-h-52 space-y-2 overflow-y-auto">
                {details.history.length ? details.history.map((item) => (
                  <div key={item.id} className="rounded-xl border border-[var(--color-border)] p-3 ui-card-body">
                    <div className="flex justify-between gap-2 font-semibold text-[var(--color-title)]"><span>{item.action === 'status_change' ? `${item.fromstatus || 'Created'} → ${item.tostatus || 'Updated'}` : item.action === 'reason_edit' ? 'Disable reason updated' : item.action === 'reset_pin' ? 'PIN reset' : 'Password reset email'}</span><span className="shrink-0 ui-feedback text-[var(--color-text-secondary)]">{formatDate(item.createdat)}</span></div>
                    {item.reasontype && <p className="mt-1 font-medium text-[var(--color-text-secondary)]">{item.reasontype}</p>}
                    {item.reason && <p className="mt-1 whitespace-pre-wrap text-[var(--color-text)]">{item.reason}</p>}
                  </div>
                )) : <p className="ui-card-body">No account history yet.</p>}
              </div>
            </>
          )}
        </DialogFrame>
      )}

      {resetAccount && (
        <DialogFrame onClose={() => { if (!submitting) { setResetAccount(null); setModalError(''); } }} labelledBy="reset-confirm-title">
          <h2 id="reset-confirm-title" className="ui-modal-title">
            {resetAction === 'reset_password' ? `Send a password reset email to ${resetAccount.email}?` : `Reset the PIN for ${resetAccount.name}?`}
          </h2>
          <p className="mt-2 ui-modal-body">
            {resetAction === 'reset_password'
              ? 'The account holder will receive a reset link by email.'
              : 'The owner will need to create a new PIN the next time they sign in.'}
          </p>
          {modalError && <p role="alert" className="mt-3 rounded-lg px-3 py-2 ui-feedback-error">{modalError}</p>}
          {modalSuccess && <p role="status" className="mt-3 rounded-lg px-3 py-2 ui-feedback-success">{modalSuccess}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" disabled={submitting} onClick={() => { setResetAccount(null); setModalSuccess(''); }} className="btn-secondary">{modalSuccess ? 'Close' : 'Cancel'}</button>
            <button type="button" disabled={submitting || Boolean(modalSuccess)} onClick={() => void confirmReset()} className="btn-primary gap-2 disabled:opacity-50">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}Confirm
            </button>
          </div>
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
            Create Account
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
      className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium cursor-pointer ${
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
