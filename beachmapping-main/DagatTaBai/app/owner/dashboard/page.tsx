'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Star,
  Users,
  Compass,
  ChevronRight,
  Eye,
  Building,
  MapPin,
  CalendarDays,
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
  const [greeting, setGreeting] = useState('Maayong buntag');
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const isFetchingRef = useRef(false);

  // Compute clean date only (e.g. "Sunday, November 1, 2026")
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
    setGreeting(nextGreeting);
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

    Promise.allSettled([beachPromise, reviewsPromise, analyticsPromise, tourPromise]).finally(() => {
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
      <div className="mx-auto w-full max-w-[1440px] space-y-6" aria-busy="true" aria-label="Loading owner dashboard">
        <div className="ui-card container-box flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-8 w-64 max-w-full" />
          </div>
          <div className="skeleton h-11 w-48 !rounded-xl" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="ui-card container-box flex min-h-44 flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="skeleton h-4 w-24" />
                <div className="skeleton h-10 w-10 !rounded-xl" />
              </div>
              <div className="skeleton h-8 w-20" />
              <div className="skeleton h-4 w-28" />
            </div>
          ))}
        </div>
        <div className="ui-card container-box space-y-4">
          <div className="skeleton h-6 w-48" />
          <div className="skeleton h-56 w-full !rounded-xl" />
        </div>
      </div>
    );
  }

  const beachName = beach?.name || 'Your Beach';
  const rating = reviews?.averageRating || beach?.averagerating || 0;
  const reviewCount = reviews?.totalReviews || 0;
  const hasMapPin = Boolean(getValidBeachCoordinates(beach?.latitude, beach?.longitude));

  // Total visits calculation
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
  const publicUrl = typeof window !== 'undefined' && beach?.slug
    ? `${window.location.origin}/beaches/${beach.slug}`
    : '';

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <header className="ui-card flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-7">
        <div className="min-w-0">
          <p className="text-[length:var(--font-label)] font-medium text-[var(--color-text-secondary)]">{greeting}</p>
          <h1 className="mt-1 truncate tracking-tight">
            {beachName}
          </h1>
        </div>
        <div className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 text-[length:var(--font-card-body)] font-medium text-[var(--color-title)] sm:self-auto">
          <CalendarDays aria-hidden="true" className="h-4 w-4 text-[var(--color-title)]" />
          <span>{formattedDate}</span>
        </div>
      </header>

      {beach && !hasMapPin && (
        <div className="ui-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-title)]" />
            <div>
              <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">Your beach is not on the map yet</p>
              <p className="mt-1 ui-card-body">
                Add a map pin to help visitors find your beach.
              </p>
            </div>
          </div>
          <Link
            className="btn-primary shrink-0"
            href="/owner/beach"
          >
            Set map pin
          </Link>
        </div>
      )}

      <section aria-label="Resort statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          className="group ui-card flex min-h-44 flex-col p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
          href="/owner/reviews"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-label)] font-medium text-[var(--color-text-secondary)]">Visitor Rating</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
              <Star aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 flex-1">
            <p className="text-[length:var(--font-h2)] font-bold text-[var(--color-title)]">
              {reviewCount > 0 ? `${rating.toFixed(1)} / 5` : 'No ratings yet'}
            </p>
          </div>
          <p className="mt-4 flex items-center gap-1 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] group-hover:underline">
            {reviewCount} review{reviewCount === 1 ? '' : 's'}
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </p>
        </Link>

        <article className="ui-card flex min-h-44 flex-col p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-label)] font-medium text-[var(--color-text-secondary)]">Total Visits</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
              <Eye aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-4 flex-1 text-[length:var(--font-h2)] font-bold tabular-nums text-[var(--color-title)]">
            {totalVisits.toLocaleString('en-US')}
          </p>
          <p className="mt-4 text-[length:var(--font-card-body)] font-medium text-[var(--color-text-secondary)]">
            {dailyAverage.toFixed(1)} / day
          </p>
        </article>

        <Link
          className="group ui-card flex min-h-44 flex-col p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
          href="/owner/beach#cottages"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-label)] font-medium text-[var(--color-text-secondary)]">Cottages &amp; Sheds</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
              <Building aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-4 flex-1 text-[length:var(--font-h2)] font-bold tabular-nums text-[var(--color-title)]">
            {cottageCount === null ? 'Not available' : `${cottageCount} listed`}
          </p>
          <p className="mt-4 flex items-center gap-1 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] group-hover:underline">
            Manage
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </p>
        </Link>

        <Link
          className="group ui-card flex min-h-44 flex-col p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
          href="/owner/beach#tour"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[length:var(--font-label)] font-medium text-[var(--color-text-secondary)]">360° Virtual Tour</span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
              <Compass aria-hidden="true" className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-4 flex-1">
            <span className="inline-flex min-h-8 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
              {tourStatus === 'approved' ? 'Approved' : tourStatus === 'review' ? 'Review' : 'In progress'}
            </span>
          </div>
          <p className="mt-4 flex items-center gap-1 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] group-hover:underline">
            {tourStatus === 'approved' ? 'View tour' : tourStatus === 'review' ? 'View review' : 'Continue setup'}
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </p>
        </Link>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
        <section className="ui-card min-w-0 p-4 shadow-2xs sm:p-6 lg:col-span-2">
          <VisitsBarChart
            title="Resort Page Views"
            data={visitsChartData}
            pageUrl={publicUrl}
          />
        </section>

        <section className="ui-card min-w-0 p-5 shadow-2xs sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="ui-card-title">
              Recent Guest Reviews
            </h2>
            <Link
              className="inline-flex shrink-0 items-center gap-1 rounded-lg text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] hover:underline"
              href="/owner/reviews"
            >
              View All ({reviewCount})
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>

          {reviews?.reviews && reviews.reviews.length > 0 ? (
            <div className="mt-4 divide-y divide-[var(--color-border)]">
              {reviews.reviews.slice(0, 4).map((review) => (
                <article className="space-y-2 py-4 first:pt-1 last:pb-0" key={review.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                        {review.user_name || 'Verified Visitor'}
                      </p>
                      <div aria-label={`${review.rating} out of 5 stars`} className="mt-1 flex text-[var(--color-gold)]">
                        {Array.from({ length: review.rating }).map((_, index) => (
                          <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" key={index} />
                        ))}
                      </div>
                    </div>
                    <time className="shrink-0 text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]" dateTime={review.createdat}>
                      {new Date(review.createdat).toLocaleDateString()}
                    </time>
                  </div>
                  <p className="line-clamp-4 ui-card-body">
                    {review.comment}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center py-8 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
                <Users aria-hidden="true" className="h-5 w-5" />
              </span>
              <p className="mt-4 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                No guest reviews posted yet
              </p>
              <p className="mt-1 max-w-xs ui-card-body">
                When tourists visit your beach and leave reviews, they will automatically appear here.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
