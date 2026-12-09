'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Star,
  Users,
  Compass,
  ChevronRight,
  Clock,
  Eye,
  Building,
  MapPin,
} from 'lucide-react';
import type { BeachRecord } from '@/lib/db/beaches';
import type { AnalyticsPoint } from '@/components/ui/analytics-bar-chart';
import { VisitsBarChart, type VisitsBarPoint } from '@/components/owner/VisitsBarChart';
import { getValidBeachCoordinates } from '@/lib/utils/beach-coordinates';
import { useRealtimeSync } from '@/lib/realtime-sync';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

interface ReviewAnalytics {
  totalReviews: number;
  averageRating: number;
  recommendationRate: number;
  reviews?: Array<{
    id: string;
    rating: number;
    comment: string;
    user_name: string;
    createdat: string;
  }>;
}

export default function OwnerDashboardPage() {
  const [beach, setBeach] = useState<BeachRecord | null>(null);
  const [reviews, setReviews] = useState<ReviewAnalytics | null>(null);
  const [visitorPoints, setVisitorPoints] = useState<AnalyticsPoint[] | null>(null);
  const [cottageCount, setCottageCount] = useState<number | null>(null);
  const [tourStatus, setTourStatus] = useState<'in_progress' | 'review' | 'approved'>('in_progress');
  const [deletionRequest, setDeletionRequest] = useState<{
    beachName: string;
    scheduledFor: string | null;
    daysRemaining: number | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [greeting, setGreeting] = useState('Maayong buntag');
  const showSkeleton = useDelayedLoading(loading, 300);
  const isFetchingRef = useRef(false);

  const formattedDate = useMemo(() => {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, []);

  useEffect(() => {
    const hour = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(new Date()).find((part) => part.type === 'hour');
    const parsedHour = Number(hour?.value || 0);
    let nextGreeting = 'Maayong buntag';
    if (parsedHour >= 12 && parsedHour < 13) nextGreeting = 'Maayong udto';
    else if (parsedHour >= 13 && parsedHour < 18) nextGreeting = 'Maayong hapon';
    else if (parsedHour >= 18 || parsedHour < 5) nextGreeting = 'Maayong gabii';
    else if (parsedHour >= 5 && parsedHour < 12) nextGreeting = 'Maayong buntag';
    else nextGreeting = 'Maayong udto';
    const timer = window.setTimeout(() => setGreeting(nextGreeting), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const loadDashboard = () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    const beachPromise = fetch('/api/owner/beach', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then(async (beaches) => {
        if (Array.isArray(beaches) && beaches.length > 0) {
          setBeach(beaches[0]);
          const catalogResponse = await fetch(
            `/api/owner/beach/catalog?beachid=${encodeURIComponent(beaches[0].id)}`,
            { cache: 'no-store' },
          );
          const catalogData = await catalogResponse.json();
          if (!catalogResponse.ok || !Array.isArray(catalogData.items?.cottage)) {
            throw new Error(catalogData.error || 'Failed to load cottage count.');
          }
          setCottageCount(catalogData.items.cottage.length);
        } else {
          setCottageCount(0);
        }
      })
      .catch((error: unknown) => {
        console.error('Owner cottage count error:', error);
        setCottageCount(null);
      })
      .finally(() => {
        setLoading(false);
      });

    const reviewsPromise = fetch('/api/owner/reviews', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((reviewData) => {
        if (reviewData && typeof reviewData.totalReviews === 'number') {
          setReviews(reviewData);
        }
      })
      .catch(() => {});

    const analyticsPromise = fetch('/api/owner/analytics', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((visitorData) => {
        if (Array.isArray(visitorData?.points)) {
          setVisitorPoints(visitorData.points);
        }
      })
      .catch(() => {});

    const tourPromise = fetch('/api/owner/beach/tour-request', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((tourData) => {
        if (tourData?.status === 'in_progress' || tourData?.status === 'review' || tourData?.status === 'approved') {
          setTourStatus(tourData.status);
        }
      })
      .catch(() => {});

    const deletionPromise = fetch('/api/owner/beach/deletion-request', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Object.prototype.hasOwnProperty.call(data, 'deletionRequest')) {
          setDeletionRequest(data.deletionRequest || null);
        }
      })
      .catch(() => {});

    Promise.allSettled([beachPromise, reviewsPromise, analyticsPromise, tourPromise, deletionPromise]).finally(() => {
      isFetchingRef.current = false;
    });
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useRealtimeSync(() => {
    loadDashboard();
  });

  if (loading) {
    if (!showSkeleton) {
      return <div className="min-h-[60vh]" aria-hidden="true" />;
    }
    return (
      <div className="-mx-3 -my-2 min-h-full bg-[var(--color-bg)] p-4 text-[var(--color-text)] sm:-mx-6 sm:-my-6 sm:p-6 lg:-mx-8 lg:-my-8 lg:p-8" aria-busy="true" aria-label="Loading owner dashboard">
        <div className="mx-auto w-full max-w-[1440px] space-y-6">
        <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="space-y-2">
            <div className="h-4 w-36 animate-pulse rounded bg-[#F5F6F7]" />
            <div className="h-8 w-64 max-w-full animate-pulse rounded bg-[#F5F6F7]" />
          </div>
          <div className="h-11 w-48 animate-pulse rounded-xl bg-[#F5F6F7]" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex min-h-44 flex-col justify-between rounded-[20px] border border-[#E6E8EB] bg-white p-5">
              <div className="flex items-center justify-between">
                <div className="h-4 w-24 animate-pulse rounded bg-[#F5F6F7]" />
                <div className="h-10 w-10 animate-pulse rounded-xl bg-[#F5F6F7]" />
              </div>
              <div className="h-8 w-20 animate-pulse rounded bg-[#F5F6F7]" />
              <div className="h-4 w-28 animate-pulse rounded bg-[#F5F6F7]" />
            </div>
          ))}
        </div>
        <div className="space-y-4 rounded-[20px] border border-[#E6E8EB] bg-white p-5">
          <div className="h-6 w-48 animate-pulse rounded bg-[#F5F6F7]" />
          <div className="h-56 w-full animate-pulse rounded-xl bg-[#F5F6F7]" />
        </div>
        </div>
      </div>
    );
  }

  const beachName = beach?.name || 'Your Beach';
  const rating = reviews?.averageRating || beach?.averagerating || 0;
  const reviewCount = reviews?.totalReviews || 0;
  const hasMapPin = Boolean(getValidBeachCoordinates(beach?.latitude, beach?.longitude));

  const totalVisits = visitorPoints
    ? visitorPoints.reduce((acc, p) => acc + p.visitors, 0)
    : 0;
  const dailyAverage = totalVisits / 7;
  const visitsChartData: VisitsBarPoint[] | null = visitorPoints?.map(({ date, visitors }) => {
    const parsedDate = new Date(`${date}T12:00:00.000Z`);
    return {
      date,
      label: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(parsedDate),
      dayOfMonth: parsedDate.getUTCDate(),
      value: visitors,
    };
  }) ?? null;
  return (
      <div className="-mx-3 -my-2 min-h-full bg-[var(--color-bg)] p-4 text-[var(--color-text)] sm:-mx-6 sm:-my-6 sm:p-6 lg:-mx-8 lg:-my-8 lg:p-8">
      <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="ui-page-title leading-tight">{greeting}</h1>
          <p className="mt-1 ui-body text-[var(--color-text-secondary)]">{formattedDate}</p>
          <p className="mt-1 ui-card-title break-words">{beachName}</p>
        </div>
      </header>

      {deletionRequest && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[20px] border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100"
        >
          <div className="flex items-start gap-3">
            <Clock aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
            <div>
              <p className="text-sm font-semibold">
                Beach deletion request is on process ({deletionRequest.daysRemaining ?? 7}{' '}
                {(deletionRequest.daysRemaining ?? 7) === 1 ? 'day' : 'days'} remaining)
              </p>
              <p className="mt-0.5 text-xs opacity-90">
                Your request to delete {deletionRequest.beachName} is pending in Admin Manage Beaches
                {deletionRequest.scheduledFor
                  ? ` (scheduled for ${new Date(deletionRequest.scheduledFor).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})`
                  : ''}.
              </p>
            </div>
          </div>
          <Link
            href="/owner/account#delete-beach"
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-amber-400 bg-white px-4 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-neutral-900 dark:text-amber-200"
          >
            Manage request
          </Link>
        </div>
      )}

      {beach && !hasMapPin && (
        <div className="flex flex-col gap-3 rounded-[20px] border border-[#E6E8EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#12355B]" />
            <div>
              <p className="text-[length:var(--font-body)] font-semibold text-[#12355B]">Your beach is not on the map yet</p>
              <p className="mt-1 text-[length:var(--font-body)] text-[#4A5F78]">
                Add a map pin to help visitors find your beach.
              </p>
            </div>
          </div>
          <Link
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-[#12355B] bg-white px-4 text-[length:var(--font-body)] font-semibold text-[#12355B] transition-colors hover:bg-[#F5F6F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12355B]"
            href="/owner/beach"
          >
            Set map pin
          </Link>
        </div>
      )}

      <section aria-label="Resort statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          className="group flex min-h-44 flex-col rounded-[20px] border border-[#E6E8EB] bg-white p-5 transition-colors hover:bg-[#F5F6F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12355B] sm:p-6"
          href="/owner/reviews"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-body)] font-medium text-[#4A5F78]">Visitor Rating</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#E6E8EB] bg-[#F5F6F7] text-[#12355B]">
              <Star aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 flex-1">
            <p className="text-[length:var(--font-h2)] font-bold tabular-nums text-[#12355B]">
              {reviewCount > 0 ? `${rating.toFixed(1)} / 5` : 'No ratings yet'}
            </p>
          </div>
          <p className="mt-4 flex items-center gap-1 text-[length:var(--font-body)] font-semibold text-[#12355B] group-hover:underline">
            {reviewCount} review{reviewCount === 1 ? '' : 's'}
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </p>
        </Link>

        <article className="flex min-h-44 flex-col rounded-[20px] border border-[#E6E8EB] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-body)] font-medium text-[#4A5F78]">Total Visits</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#E6E8EB] bg-[#F5F6F7] text-[#12355B]">
              <Eye aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-4 flex-1 text-[length:var(--font-h2)] font-bold tabular-nums text-[#12355B]">
            {totalVisits.toLocaleString('en-US')}
          </p>
          <p className="mt-4 text-[length:var(--font-body)] font-medium text-[#4A5F78]">
            {dailyAverage.toFixed(1)} / day
          </p>
        </article>

        <Link
          className="group flex min-h-44 flex-col rounded-[20px] border border-[#E6E8EB] bg-white p-5 transition-colors hover:bg-[#F5F6F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12355B] sm:p-6"
          href="/owner/beach#cottages"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-body)] font-medium text-[#4A5F78]">Cottages &amp; Sheds</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#E6E8EB] bg-[#F5F6F7] text-[#12355B]">
              <Building aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-4 flex-1 text-[length:var(--font-h2)] font-bold tabular-nums text-[#12355B]">
            {cottageCount === null ? 'Not available' : `${cottageCount} listed`}
          </p>
          <p className="mt-4 flex items-center gap-1 text-[length:var(--font-body)] font-semibold text-[#12355B] group-hover:underline">
            Manage
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </p>
        </Link>

        <Link
          className="group flex min-h-44 flex-col rounded-[20px] border border-[#E6E8EB] bg-white p-5 transition-colors hover:bg-[#F5F6F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12355B] sm:p-6"
          href="/owner/beach#tour"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-body)] font-medium text-[#4A5F78]">360° Virtual Tour</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#E6E8EB] bg-[#F5F6F7] text-[#12355B]">
              <Compass aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 flex-1">
            <span className="inline-flex min-h-8 items-center rounded-full border border-[#E6E8EB] bg-[#F5F6F7] px-3 text-[length:var(--font-body)] font-semibold text-[#12355B]">
              {tourStatus === 'approved' ? 'Approved' : tourStatus === 'review' ? 'Review' : 'In progress'}
            </span>
          </div>
          <p className="mt-4 flex items-center gap-1 text-[length:var(--font-body)] font-semibold text-[#12355B] group-hover:underline">
            {tourStatus === 'approved' ? 'View Tour' : tourStatus === 'review' ? 'View Review' : 'Continue Setup'}
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </p>
        </Link>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
        <section className="min-w-0 rounded-[20px] border border-[#E6E8EB] bg-white p-4 sm:p-6 lg:col-span-2">
          <VisitsBarChart
            title="Resort Page Views"
            data={visitsChartData}
          />
        </section>

        <section className="min-w-0 rounded-[20px] border border-[#E6E8EB] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-[length:var(--font-h2)] font-bold text-[#12355B]">
              Recent Guest Reviews
            </h2>
            <Link
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg text-[length:var(--font-body)] font-semibold text-[#12355B] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12355B]"
              href="/owner/reviews"
            >
              View All ({reviewCount})
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>

          {reviews?.reviews && reviews.reviews.length > 0 ? (
            <div className="mt-4 divide-y divide-[#E6E8EB]">
              {reviews.reviews.slice(0, 4).map((review) => (
                <article className="space-y-2 py-4 first:pt-1 last:pb-0" key={review.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[length:var(--font-body)] font-semibold text-[#12355B]">
                        {review.user_name || 'Verified Visitor'}
                      </p>
                      <div aria-label={`${review.rating} out of 5 stars`} className="mt-1 flex text-[#12355B]">
                        {Array.from({ length: review.rating }).map((_, index) => (
                          <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" key={index} />
                        ))}
                      </div>
                    </div>
                    <time className="shrink-0 text-[length:var(--font-label)] text-[#4A5F78]" dateTime={review.createdat}>
                      {new Date(review.createdat).toLocaleDateString()}
                    </time>
                  </div>
                  <p className="line-clamp-4 text-[length:var(--font-body)] leading-6 text-[#4A5F78]">
                    {review.comment}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-xl bg-[#F5F6F7] px-5 py-8 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full border border-[#E6E8EB] bg-white text-[#12355B]">
                <Users aria-hidden="true" className="h-5 w-5" />
              </span>
              <p className="mt-4 text-[length:var(--font-body)] font-semibold text-[#12355B]">
                No guest reviews posted yet
              </p>
              <p className="mt-1 max-w-xs text-[length:var(--font-body)] leading-6 text-[#4A5F78]">
                When tourists visit your beach and leave reviews, they will automatically appear here.
              </p>
            </div>
          )}
        </section>
      </div>
      </div>
    </div>
  );
}
