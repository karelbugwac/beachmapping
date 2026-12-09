'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardList, Loader2, Search } from 'lucide-react';

type DateRange = 'today' | '7days' | 'month' | '3months' | '6months' | 'custom' | 'all';

interface AuditLog {
  id: string;
  actor_name: string | null;
  actor_role: string | null;
  target_name: string | null;
  target_role: string | null;
  action: string;
  description: string;
  module: string;
  result: 'success' | 'failure';
  created_at: string;
}

interface AuditLogResponse {
  logs: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
}

const dateRanges: Array<{ value: DateRange; label: string; months?: number; days?: number }> = [
  { value: 'today', label: 'Today' },
  { value: '7days', label: 'Last 7 Days', days: 6 },
  { value: 'month', label: 'Last Month', months: 1 },
  { value: '3months', label: 'Last 3 Months', months: 3 },
  { value: '6months', label: 'Last 6 Months', months: 6 },
  { value: 'custom', label: 'Custom Date Range' },
  { value: 'all', label: 'All History' },
];

const activityOptions = [
  ['account_created', 'Account created'],
  ['account_creation_failed', 'Account creation failed'],
  ['password_reset_requested', 'Password reset requested'],
  ['pin_reset_requested', 'PIN reset requested'],
  ['account_status_changed', 'Account status changed'],
  ['account_details_updated', 'Account details updated'],
  ['account_deleted', 'Account deleted (30-day archive)'],
  ['account_restored', 'Account restored'],
  ['account_permanently_deleted', 'Account permanently deleted'],
  ['account_deletion_requested', 'Account deletion requested'],
  ['account_deletion_cancelled', 'Account deletion cancelled'],
  ['application_submitted', 'Application submitted'],
  ['application_resubmitted', 'Application resubmitted'],
  ['application_status_changed', 'Application status changed'],
  ['documents_reviewed', 'Application documents reviewed'],
  ['all_devices_signed_out', 'Signed out all devices'],
  ['device_signed_out', 'Signed out device'],
  ['user_login', 'User login'],
  ['user_logout', 'User logout'],
  ['failed_login', 'Failed login'],
  ['beach_listing_created', 'Beach listing created'],
  ['beach_listing_updated', 'Beach listing updated'],
  ['beach_listing_deleted', 'Beach listing deleted'],
  ['beach_deleted', 'Beach deleted (30-day archive)'],
  ['beach_restored', 'Beach restored'],
  ['beach_permanently_deleted', 'Beach permanently deleted'],
  ['beach_deletion_requested', 'Beach deletion requested'],
  ['beach_deletion_cancelled', 'Beach deletion cancelled'],
] as const;

function localDateStart(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatRole(role: string | null) {
  if (!role) return 'Unknown';
  return role.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatActivity(action: string) {
  return activityOptions.find(([value]) => value === action)?.[1] ||
    action.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatTimestampParts(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { date: 'Unknown date', time: '' };
  }
  return {
    date: new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    }).format(date),
    time: new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
      timeZoneName: 'short',
    }).format(date),
  };
}

export function AuditLogManagement() {
  const [dateRange, setDateRange] = useState<DateRange>('7days');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('all');
  const [role, setRole] = useState('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AuditLogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchDraft, setSearchDraft] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchDraft.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  const dateBounds = useMemo(() => {
    if (dateRange === 'all') return { start: '', end: '' };
    if (dateRange === 'custom') {
      if (!customStart || !customEnd) return { start: '', end: '' };
      const endDate = localDateStart(customEnd);
      endDate.setDate(endDate.getDate() + 1);
      return {
        start: localDateStart(customStart).toISOString(),
        end: endDate.toISOString(),
      };
    }
    const range = dateRanges.find((item) => item.value === dateRange);
    const today = new Date();
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (range?.days) start.setDate(start.getDate() - range.days);
    if (range?.months) {
      const month = start.getMonth() - range.months;
      const firstOfTargetMonth = new Date(start.getFullYear(), month, 1);
      const finalDay = new Date(firstOfTargetMonth.getFullYear(), firstOfTargetMonth.getMonth() + 1, 0).getDate();
      start.setFullYear(firstOfTargetMonth.getFullYear(), firstOfTargetMonth.getMonth(), Math.min(start.getDate(), finalDay));
    }
    return { start: start.toISOString(), end: end.toISOString() };
  }, [dateRange, customEnd, customStart]);
  const customRangeIncomplete = dateRange === 'custom' && (!customStart || !customEnd);
  const customRangeInvalid = dateRange === 'custom' && Boolean(customStart && customEnd && customStart > customEnd);
  const visibleData = customRangeIncomplete || customRangeInvalid
    ? { logs: [], total: 0, page: 1, pageSize: 25 }
    : data;
  const visibleError = customRangeInvalid
    ? 'The start date must be on or before the end date.'
    : customRangeIncomplete ? '' : error;
  const visibleLoading = loading && !customRangeIncomplete && !customRangeInvalid;

  useEffect(() => {
    if (customRangeIncomplete || customRangeInvalid) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '25',
      sort,
      action,
      role,
      q: search,
    });
    if (dateBounds.start) params.set('start', dateBounds.start);
    if (dateBounds.end) params.set('end', dateBounds.end);
    const loadingTimer = window.setTimeout(() => {
      setLoading(true);
      setError('');
    }, 0);
    void fetch(`/api/admin/audit-logs?${params.toString()}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load audit logs.');
        setData(result);
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return;
        setError(fetchError instanceof Error ? fetchError.message : 'Could not load audit logs.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      window.clearTimeout(loadingTimer);
      controller.abort();
    };
  }, [action, customRangeIncomplete, customRangeInvalid, dateBounds, dateRange, page, role, search, sort]);

  const totalPages = Math.max(1, Math.ceil((visibleData?.total || 0) / 25));

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)]">
          <ClipboardList className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">Audit Logs</h1>
          <p className="mt-1 text-[length:var(--font-body)] text-[var(--color-text)]">Review recorded account and application activity.</p>
        </div>
      </header>

      <section className="ui-card p-4 sm:p-5 space-y-4" aria-label="Audit log filters">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="ui-label min-w-0">
            Date range
            <select value={dateRange} onChange={(event) => { setDateRange(event.target.value as DateRange); setPage(1); }} className="mt-1.5 ui-field font-normal">
              {dateRanges.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="ui-label min-w-0">
            Activity type
            <select value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} className="mt-1.5 ui-field font-normal">
              <option value="all">All activities</option>
              {activityOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="ui-label min-w-0">
            Account role
            <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} className="mt-1.5 ui-field font-normal">
              <option value="all">All roles</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
              <option value="beach_owner">Beach Owner</option>
              <option value="beach_manager">Beach Manager</option>
              <option value="beach_owner_applicant">Beach Owner Applicant</option>
            </select>
          </label>
          <label className="ui-label min-w-0">
            Sort
            <select value={sort} onChange={(event) => { setSort(event.target.value as 'newest' | 'oldest'); setPage(1); }} className="mt-1.5 ui-field font-normal">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
        {dateRange === 'custom' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="ui-label min-w-0">From
              <input type="date" value={customStart} max={customEnd || undefined} onChange={(event) => { setCustomStart(event.target.value); setPage(1); }} className="mt-1.5 ui-field font-normal" />
            </label>
            <label className="ui-label min-w-0">To
              <input type="date" value={customEnd} min={customStart || undefined} onChange={(event) => { setCustomEnd(event.target.value); setPage(1); }} className="mt-1.5 ui-field font-normal" />
            </label>
          </div>
        )}
        <div className="max-w-lg">
          <label htmlFor="audit-log-search" className="ui-label">
            Search by name or username
          </label>
          <div className="relative mt-1.5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]" aria-hidden="true" />
            <input id="audit-log-search" type="search" maxLength={60} value={searchDraft} onChange={(event) => { setSearchDraft(event.target.value); setPage(1); }} placeholder="Search activity participants..." className="ui-field !pl-10 font-normal" />
          </div>
        </div>
      </section>

      <section className="ui-surface overflow-hidden" aria-label="Audit log results" aria-live="polite">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
          <p className="ui-card-title text-sm">{visibleData?.total ?? 0} matching records</p>
          {visibleLoading && <Loader2 className="h-4 w-4 animate-spin text-[var(--color-title)]" aria-label="Loading audit logs" />}
        </div>
        {visibleError ? (
          <div className="p-4">
            <p role="alert" className="rounded-xl px-4 py-3 ui-feedback-error">{visibleError}</p>
          </div>
        ) : !visibleLoading && !visibleData?.logs.length ? (
          <p className="p-10 text-center ui-card-body">No audit records match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-sm">
              <thead className="bg-[var(--color-bg)] text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                <tr>
                  <th className="px-3 py-3 pl-4">Activity ID</th>
                  <th className="px-3 py-3">User / Role</th>
                  <th className="px-3 py-3">Activity</th>
                  <th className="px-3 py-3">Description</th>
                  <th className="px-3 py-3">Module</th>
                  <th className="px-3 py-3">Result</th>
                  <th className="px-3 py-3 pr-4">Date &amp; exact time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {visibleData?.logs.map((log) => {
                  const timestamp = formatTimestampParts(log.created_at);
                  return (
                    <tr key={log.id} className="align-top text-[var(--color-text)]">
                      <td className="w-[116px] max-w-[116px] break-all px-3 py-3 pl-4 font-mono text-[11px] leading-snug text-[var(--color-text-secondary)]">{log.id}</td>
                      <td className="min-w-[120px] max-w-[170px] break-words px-3 py-3">
                        <div className="font-semibold text-[var(--color-title)]">{log.actor_name || 'Unknown user'}</div>
                        <div className="ui-feedback text-[var(--color-text-secondary)]">{formatRole(log.actor_role)}</div>
                        {log.target_name && log.target_name !== log.actor_name && <div className="mt-1 ui-feedback text-[var(--color-text-secondary)]">Target: {log.target_name} ({formatRole(log.target_role)})</div>}
                      </td>
                      <td className="min-w-[96px] px-3 py-3 font-semibold text-[var(--color-title)]">{formatActivity(log.action)}</td>
                      <td className="min-w-[140px] max-w-[240px] whitespace-pre-wrap break-words px-3 py-3 ui-card-body">{log.description}</td>
                      <td className="whitespace-nowrap px-3 py-3 ui-card-body">{formatRole(log.module)}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 ui-feedback border ${log.result === 'success' ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]' : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger-border)]'}`}>
                          {log.result === 'success' ? 'Success' : 'Failure'}
                        </span>
                      </td>
                      <td className="min-w-[148px] px-3 py-3 pr-4 tabular-nums">
                        <div className="text-xs font-medium text-[var(--color-title)]">{timestamp.date}</div>
                        {timestamp.time && <div className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{timestamp.time}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-[var(--color-border)] px-4 py-3">
          <span className="ui-feedback text-[var(--color-text-secondary)]">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || visibleLoading} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page" className="btn-secondary min-h-11 min-w-11 !px-0 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" disabled={page >= totalPages || visibleLoading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} aria-label="Next page" className="btn-secondary min-h-11 min-w-11 !px-0 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </section>
    </div>
  );
}
