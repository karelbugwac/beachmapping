'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  House,
  Users,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { AnalyticsPoint } from '@/components/ui/analytics-bar-chart';
import { showToast } from '@/components/ui/feedback-toasts';
import { useRealtimeSync } from '@/lib/realtime-sync';

interface DashboardStats {
  pendingApplications: number | null;
  activeBeaches: number | null;
  totalReviews: number | null;
  totalUsers: number | null;
  loading: boolean;
}

function isAnalyticsPoint(point: unknown): point is AnalyticsPoint {
  return (
    typeof point === 'object' &&
    point !== null &&
    'date' in point &&
    'visitors' in point &&
    typeof point.date === 'string' &&
    Number.isFinite(new Date(`${point.date}T12:00:00`).getTime()) &&
    typeof point.visitors === 'number' &&
    Number.isFinite(point.visitors) &&
    point.visitors >= 0
  );
}

function formatVisitorDate(date: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('en', options).format(new Date(`${date}T12:00:00Z`));
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    pendingApplications: null,
    activeBeaches: null,
    totalReviews: null,
    totalUsers: null,
    loading: true,
  });
  const [visitorPoints, setVisitorPoints] = useState<AnalyticsPoint[] | null>(null);
  const [visitorStatus, setVisitorStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const isFetchingRef = useRef(false);

  const loadStats = async (): Promise<boolean | null> => {
    if (isFetchingRef.current) return null;
    isFetchingRef.current = true;
    try {
      const [appRes, beachRes, analyticsRes, reviewsRes, userRes] = await Promise.all([
        fetch('/api/applications', { cache: 'no-store' }),
        fetch('/api/beaches', { cache: 'no-store' }),
        fetch('/api/admin/analytics/visitors', { cache: 'no-store' }),
        fetch('/api/admin/reviews', { cache: 'no-store' }),
        fetch('/api/admin/users?summary=true', { cache: 'no-store' }),
      ]);

      const appData = appRes.ok ? await appRes.json() : null;
      const beachData = beachRes.ok ? await beachRes.json() : null;
      const analyticsData = analyticsRes.ok ? await analyticsRes.json() : null;
      const reviewsData = reviewsRes.ok ? await reviewsRes.json() : null;
      const userData = userRes.ok ? await userRes.json() : null;

      const apps = Array.isArray(appData?.applications)
        ? appData.applications as { status?: string }[]
        : null;
      const pending = apps?.filter((application) => application.status === 'pending').length ?? null;
      const beaches = Array.isArray(beachData) ? beachData : null;
      const reviews = Array.isArray(reviewsData?.reviews)
        ? reviewsData.reviews as { review_type?: string }[]
        : null;
      const totalReviews = reviews?.filter((review) => review.review_type !== 'platform').length ?? null;
      const totalUsers =
        typeof userData?.stats?.total === 'number'
          ? userData.stats.total
          : Array.isArray(userData?.users)
          ? userData.users.length
          : null;

      setStats({
        pendingApplications: pending,
        activeBeaches: beaches?.length ?? null,
        totalReviews,
        totalUsers,
        loading: false,
      });
      const rawPoints: unknown = analyticsData?.points;
      const points = Array.isArray(rawPoints) ? rawPoints.filter(isAnalyticsPoint) : null;
      const analyticsValid =
        analyticsRes.ok &&
        Array.isArray(rawPoints) &&
        points !== null &&
        points.length === rawPoints.length;
      if (!analyticsValid || points === null) {
        setVisitorPoints(null);
        setVisitorStatus('error');
      } else {
        setVisitorPoints(points);
        setVisitorStatus('ready');
      }
      return (
        appRes.ok &&
        beachRes.ok &&
        reviewsRes.ok &&
        userRes.ok &&
        pending !== null &&
        beaches !== null &&
        totalReviews !== null &&
        totalUsers !== null &&
        analyticsValid
      );
    } catch (err) {
      console.error('Failed to load admin dashboard stats:', err);
      setStats({
        pendingApplications: null,
        activeBeaches: null,
        totalReviews: null,
        totalUsers: null,
        loading: false,
      });
      setVisitorPoints(null);
      setVisitorStatus('error');
      return false;
    } finally {
      isFetchingRef.current = false;
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    const refreshed = await loadStats();
    setRefreshing(false);
    if (refreshed === null) return;
    showToast(
      refreshed ? 'Overview refreshed.' : 'Some overview data could not be loaded. Please try again.',
      refreshed ? 'success' : 'error'
    );
  };

  useEffect(() => {
    void loadStats();
  }, []);

  useRealtimeSync(() => {
    void loadStats();
  });

  return (
    <div className="mx-auto max-w-[75rem] space-y-5 px-4 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] text-[var(--color-title)]">
            Administration
          </h1>
          <p className="mt-1 text-[length:var(--font-body)] leading-[1.6] text-[var(--color-text)]">
            Review ownership applications, listings, and community activity.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="btn-secondary min-h-11 self-start gap-2 disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <Link
        href="/admin/applications"
        className="ui-card flex min-h-28 flex-col items-start gap-4 border-[var(--color-title)] bg-[var(--color-title)] p-4 text-[var(--color-bg)] transition-opacity hover:opacity-95 sm:flex-row sm:items-center sm:p-5"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]">
          <ShieldCheck className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="inline-flex rounded-[var(--radius-sm)] bg-[var(--btn-primary-bg)] px-2 py-1 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--btn-primary-text)]">Needs review</p>
          <p className="mt-1 text-[length:var(--font-body)] font-medium text-[var(--color-bg)]">
            <strong className="mr-1 text-3xl font-bold tabular-nums">{stats.loading ? '...' : stats.pendingApplications?.toLocaleString() ?? '—'}</strong>
            owner applications waiting for an administrator decision
          </p>
        </div>
        <span className="btn-primary min-h-12 w-full shrink-0 sm:w-auto">Review applications</span>
      </Link>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-4" aria-busy={stats.loading}>
        <Link href="/admin/beaches" className="ui-card flex min-h-28 items-center gap-4 p-5 transition-colors hover:bg-[var(--color-bg)]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg)] text-[var(--color-title)]">
            <House className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-3xl font-bold tabular-nums text-[var(--color-title)]">{stats.loading ? '...' : stats.activeBeaches?.toLocaleString() ?? '—'}</span>
            <span className="ui-card-body block">Active beaches</span>
          </span>
        </Link>
        <Link href="/admin/reviews" className="ui-card flex min-h-28 items-center gap-4 p-5 transition-colors hover:bg-[var(--color-bg)]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg)] text-[var(--color-title)]">
            <MessageSquareText className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-3xl font-bold tabular-nums text-[var(--color-title)]">{stats.loading ? '...' : stats.totalReviews?.toLocaleString() ?? '—'}</span>
            <span className="ui-card-body block">Total reviews</span>
          </span>
        </Link>
        <Link href="/admin/users" className="ui-card flex min-h-28 items-center gap-4 p-5 transition-colors hover:bg-[var(--color-bg)]">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-bg)] text-[var(--color-title)]">
            <Users className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-3xl font-bold tabular-nums text-[var(--color-title)]">{stats.loading ? '...' : stats.totalUsers?.toLocaleString() ?? '—'}</span>
            <span className="ui-card-body block">Community members</span>
          </span>
        </Link>
      </div>

      <div className="grid gap-4 min-[860px]:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <section className="ui-card min-w-0 p-4 sm:p-6" aria-label="Visitors, last 7 days">
          <h2 className="ui-card-title">Visitors, last 7 days</h2>
          <p className="ui-card-body mt-1">Daily visitor activity.</p>
          {visitorStatus === 'error' && <p role="status" className="mt-2 ui-feedback text-[var(--color-danger)]">Visitor activity could not be loaded.</p>}
          {visitorStatus === 'loading' ? (
            <div className="mt-5 h-[15rem] animate-pulse rounded-[var(--radius-md)] bg-[var(--color-bg)]" aria-label="Loading visitor activity" />
          ) : (
            <VisitorChart points={visitorPoints ?? []} />
          )}
        </section>

        <aside className="grid gap-4 sm:grid-cols-2 min-[860px]:grid-cols-2" aria-label="Visitor summary">
          <section className="ui-card flex min-h-40 flex-col justify-center p-5 sm:col-span-2 min-[860px]:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-secondary)]">Total visits</p>
            <p className="mt-2 text-5xl font-bold tabular-nums text-[var(--color-title)]">{visitorStatus === 'loading' ? '...' : visitorPoints?.reduce((total, point) => total + point.visitors, 0).toLocaleString() ?? '—'}</p>
            <p className="mt-1 ui-card-body">over the last 7 days</p>
          </section>
          <section className="ui-card min-h-32 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-secondary)]">Avg / day</p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-[var(--color-title)]">
              {visitorStatus === 'loading' ? '...' : visitorPoints?.length ? (visitorPoints.reduce((total, point) => total + point.visitors, 0) / visitorPoints.length).toFixed(1) : '—'}
            </p>
          </section>
          <section
            className="ui-card min-h-32 p-5"
            style={{ backgroundColor: 'color-mix(in srgb, var(--btn-primary-bg) 16%, var(--color-surface))' }}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--color-text-secondary)]">Peak day</p>
            <p className="mt-2 text-3xl font-bold text-[var(--color-title)]">
              {visitorStatus === 'loading' ? '...' : visitorPoints?.length
                ? formatVisitorDate(visitorPoints.reduce((peak, point) => point.visitors > peak.visitors ? point : peak, visitorPoints[0]).date, { month: 'short', day: 'numeric' })
                : '—'}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function VisitorChart({ points }: { points: AnalyticsPoint[] }) {
  const total = points.reduce((sum, point) => sum + point.visitors, 0);
  const maxVisitors = points.reduce((max, point) => Math.max(max, point.visitors), 0);
  const maxAxis = Math.max(60, Math.ceil(maxVisitors / 10) * 10);

  return (
    <div className="mt-5" aria-busy={points.length === 0}>
      <div className="relative h-[15rem]">
        <div className="pointer-events-none absolute bottom-8 left-10 right-0 top-2 flex flex-col justify-between" aria-hidden="true">
          {[maxAxis, Math.round(maxAxis / 2), 0].map((tick) => (
            <div key={tick} className="relative border-t border-dashed border-[var(--color-border)]">
              <span className="absolute -left-10 -top-3 w-8 text-right text-xs tabular-nums text-[var(--color-text-secondary)]">{tick}</span>
            </div>
          ))}
        </div>
        <ol className="absolute bottom-0 left-10 right-0 top-2 grid grid-cols-7 gap-1" aria-label="Daily visitor counts">
          {points.map((point) => {
            const isPeak = point.visitors > 0 && point.visitors === maxVisitors;
            const barHeight = Math.min(88, (point.visitors / maxAxis) * 88);
            const dateLabel = formatVisitorDate(point.date, { month: 'short', day: 'numeric' });

            return (
              <li key={point.date} className="flex min-w-0 flex-col items-center">
                <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end">
                  <span className={`mb-1 text-xs tabular-nums ${isPeak ? 'font-bold text-[var(--color-title)]' : 'font-medium text-[var(--color-text-secondary)]'}`}>
                    {point.visitors}
                  </span>
                  <span
                    className={`w-1/2 max-w-8 rounded-t-[var(--radius-sm)] ${isPeak ? 'bg-[var(--btn-primary-bg)]' : 'bg-[var(--color-title)]'}`}
                    style={{ height: point.visitors === 0 ? 0 : point.visitors === 1 ? '4px' : `${barHeight}%` }}
                    role="img"
                    aria-label={`${dateLabel}: ${point.visitors} visitors`}
                  />
                </div>
                <span className={`flex h-8 shrink-0 items-center whitespace-nowrap text-center text-xs text-[var(--color-text-secondary)] ${isPeak ? 'font-bold text-[var(--color-title)]' : ''}`}>
                  {dateLabel}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {points.length === 0 && total === 0 && (
        <p className="sr-only">No visitor data is available.</p>
      )}
    </div>
  );
}
