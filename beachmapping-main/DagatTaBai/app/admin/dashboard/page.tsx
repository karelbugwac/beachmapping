'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Users,
  MessageSquareText,
  RefreshCw,
} from 'lucide-react';
import { AnalyticsBarChart, type AnalyticsPoint } from '@/components/ui/analytics-bar-chart';
import { showToast } from '@/components/ui/feedback-toasts';
import { useRealtimeSync } from '@/lib/realtime-sync';
import { CoastalEmptyState } from '@/components/ui/coastal-empty-state';
import { BeachCottage, VerifiedSanctuary } from '@/components/ui/coastal-icons';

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

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats>({
    pendingApplications: null,
    activeBeaches: null,
    totalReviews: null,
    totalUsers: null,
    loading: true,
  });
  const [visitorPoints, setVisitorPoints] = useState<AnalyticsPoint[] | null>(null);
  const [visitorStatus, setVisitorStatus] = useState<'loading' | 'ready' | 'empty' | 'error'>('loading');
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
        setVisitorStatus(points.length > 0 ? 'ready' : 'empty');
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
    <div className="max-w-7xl mx-auto space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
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
          className="btn-secondary self-start gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {stats.loading && (
        <p role="status" className="ui-card-body">
          Loading dashboard metrics...
        </p>
      )}

      <div
        className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]"
        aria-busy={stats.loading}
      >
        <Link
          href="/admin/applications"
          className="ui-card group flex min-h-52 flex-col justify-between transition-colors hover:bg-[var(--color-bg)] sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="ui-feedback uppercase tracking-wide text-[var(--color-text-secondary)]">
                Needs review
              </span>
              <div className="mt-3 text-4xl font-bold text-[var(--color-title)] tabular-nums sm:text-5xl">
                {stats.loading ? '...' : stats.pendingApplications?.toLocaleString() ?? 'Unavailable'}
              </div>
            </div>
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
              <VerifiedSanctuary size={23} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <p className="max-w-xs ui-card-body">
              Owner applications waiting for an administrator decision.
            </p>
            <span className="btn-primary">
              Review applications
            </span>
          </div>
        </Link>

        <div className="ui-surface overflow-hidden grid grid-cols-1 divide-y divide-[var(--color-border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Link
            href="/admin/beaches"
            className="group flex min-h-32 flex-col justify-between p-5 transition-colors hover:bg-[var(--color-bg)]"
          >
            <BeachCottage size={22} className="text-[var(--color-title)]" aria-hidden="true" />
            <div>
              <div className="text-2xl font-bold tabular-nums text-[var(--color-title)]">
                {stats.loading ? '...' : stats.activeBeaches?.toLocaleString() ?? 'Unavailable'}
              </div>
              <p className="mt-1 ui-card-body font-medium">Active beaches</p>
            </div>
          </Link>
          <Link
            href="/admin/reviews"
            className="group flex min-h-32 flex-col justify-between p-5 transition-colors hover:bg-[var(--color-bg)]"
          >
            <MessageSquareText className="h-[22px] w-[22px] text-[var(--color-title)]" aria-hidden="true" />
            <div>
              <div className="text-2xl font-bold tabular-nums text-[var(--color-title)]">
                {stats.loading ? '...' : stats.totalReviews?.toLocaleString() ?? 'Unavailable'}
              </div>
              <p className="mt-1 ui-card-body font-medium">Total reviews</p>
            </div>
          </Link>
          <Link
            href="/admin/users"
            className="group flex min-h-32 flex-col justify-between p-5 transition-colors hover:bg-[var(--color-bg)]"
          >
            <Users className="h-[22px] w-[22px] text-[var(--color-title)]" aria-hidden="true" />
            <div>
              <div className="text-2xl font-bold tabular-nums text-[var(--color-title)]">
                {stats.loading ? '...' : stats.totalUsers?.toLocaleString() ?? 'Unavailable'}
              </div>
              <p className="mt-1 ui-card-body font-medium">Community members</p>
            </div>
          </Link>
        </div>
      </div>

      <section className="border-t border-[var(--color-border)] pt-6">
        {visitorStatus === 'ready' && visitorPoints ? (
          <AnalyticsBarChart title="Visitors, last 7 days" points={visitorPoints} />
        ) : visitorStatus === 'loading' ? (
          <div className="ui-card container-box space-y-4" aria-busy="true" aria-label="Loading visitor activity">
            <div className="skeleton h-5 w-48" />
            <div className="skeleton h-56 w-full !rounded-xl" />
          </div>
        ) : (
          <CoastalEmptyState
            variant={visitorStatus === 'error' ? 'error' : 'empty'}
            title={visitorStatus === 'error' ? 'Visitor activity is unavailable' : 'No visitor activity yet'}
            description={
              visitorStatus === 'error'
                ? 'Visitor activity could not be loaded. Try refreshing the overview.'
                : 'Daily visitor activity will appear here as people explore Dagat Ta Bai.'
            }
            className="py-5"
          />
        )}
      </section>
    </div>
  );
}
