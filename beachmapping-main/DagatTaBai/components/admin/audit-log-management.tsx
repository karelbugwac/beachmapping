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
  ['application_submitted', 'Application submitted'],
  ['application_resubmitted', 'Application resubmitted'],
  ['application_status_changed', 'Application status changed'],
  ['documents_reviewed', 'Application documents reviewed'],
  ['all_devices_signed_out', 'Signed out all devices'],
  ['user_login', 'User login'],
  ['user_logout', 'User logout'],
  ['failed_login', 'Failed login'],
  ['beach_listing_created', 'Beach listing created'],
  ['beach_listing_updated', 'Beach listing updated'],
  ['beach_listing_deleted', 'Beach listing deleted'],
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

function formatTimestamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown date'
    : new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
      timeZoneName: 'short',
    }).format(date);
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
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-navy-50 text-brand-navy-600 dark:bg-brand-navy-900/50 dark:text-brand-teal-300">
          <ClipboardList className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-brand-navy-500 dark:text-white sm:text-3xl">Audit Logs</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">Review recorded account and application activity.</p>
        </div>
      </header>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900" aria-label="Audit log filters">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-bold text-slate-600 dark:text-neutral-300">
            Date range
            <select value={dateRange} onChange={(event) => { setDateRange(event.target.value as DateRange); setPage(1); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
              {dateRanges.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600 dark:text-neutral-300">
            Activity type
            <select value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
              <option value="all">All activities</option>
              {activityOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600 dark:text-neutral-300">
            Account role
            <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
              <option value="all">All roles</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
              <option value="beach_owner">Beach Owner</option>
              <option value="beach_manager">Beach Manager</option>
              <option value="beach_owner_applicant">Beach Owner Applicant</option>
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600 dark:text-neutral-300">
            Sort
            <select value={sort} onChange={(event) => { setSort(event.target.value as 'newest' | 'oldest'); setPage(1); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
        {dateRange === 'custom' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-slate-600 dark:text-neutral-300">From
              <input type="date" value={customStart} max={customEnd || undefined} onChange={(event) => { setCustomStart(event.target.value); setPage(1); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal dark:border-neutral-700 dark:bg-neutral-950" />
            </label>
            <label className="text-xs font-bold text-slate-600 dark:text-neutral-300">To
              <input type="date" value={customEnd} min={customStart || undefined} onChange={(event) => { setCustomEnd(event.target.value); setPage(1); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal dark:border-neutral-700 dark:bg-neutral-950" />
            </label>
          </div>
        )}
        <label className="relative block max-w-lg text-xs font-bold text-slate-600 dark:text-neutral-300">
          Search by name or username
          <Search className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input type="search" maxLength={60} value={searchDraft} onChange={(event) => { setSearchDraft(event.target.value); setPage(1); }} placeholder="Search activity participants..." className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm font-normal dark:border-neutral-700 dark:bg-neutral-950 dark:text-white" />
        </label>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900" aria-label="Audit log results" aria-live="polite">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-neutral-800">
          <p className="text-sm font-bold text-slate-700 dark:text-neutral-200">{visibleData?.total ?? 0} matching records</p>
          {visibleLoading && <Loader2 className="h-4 w-4 animate-spin text-brand-navy-500" aria-label="Loading audit logs" />}
        </div>
        {visibleError ? (
          <p role="alert" className="p-6 text-sm text-rose-700 dark:text-rose-300">{visibleError}</p>
        ) : !visibleLoading && !visibleData?.logs.length ? (
          <p className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">No audit records match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:bg-neutral-950 dark:text-neutral-400">
                <tr>
                  <th className="px-4 py-3">Activity ID</th>
                  <th className="px-4 py-3">User / Role</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Date &amp; exact time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-neutral-800">
                {visibleData?.logs.map((log) => (
                  <tr key={log.id} className="align-top text-slate-700 dark:text-neutral-200">
                    <td className="px-4 py-3 font-mono text-[10px] text-slate-500">{log.id}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{log.actor_name || 'Unknown user'}</div>
                      <div className="text-xs text-slate-500">{formatRole(log.actor_role)}</div>
                      {log.target_name && log.target_name !== log.actor_name && <div className="mt-1 text-xs text-slate-500">Target: {log.target_name} ({formatRole(log.target_role)})</div>}
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatActivity(log.action)}</td>
                    <td className="max-w-sm whitespace-pre-wrap px-4 py-3 text-xs leading-relaxed">{log.description}</td>
                    <td className="px-4 py-3 text-xs">{formatRole(log.module)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${log.result === 'success' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>
                        {log.result === 'success' ? 'Success' : 'Failure'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs">{formatTimestamp(log.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 dark:border-neutral-800">
          <span className="text-xs text-slate-500 dark:text-neutral-400">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1 || visibleLoading} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page" className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" disabled={page >= totalPages || visibleLoading} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} aria-label="Next page" className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </section>
    </div>
  );
}
