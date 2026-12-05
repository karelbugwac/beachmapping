'use client';

import React from 'react';
import Link from 'next/link';
import { Star, Clock, Image as ImageIcon, ThumbsUp } from 'lucide-react';

interface StatLedgerProps {
  rating?: number;
  reviewCount?: number;
  photoCount?: number;
  openingHours?: string;
  recommendationRate?: number;
}

export function StatLedger({
  rating = 0,
  reviewCount = 0,
  photoCount = 0,
  openingHours = '8:00 AM – 6:00 PM',
  recommendationRate = 0,
}: StatLedgerProps) {
  const hasReviews = reviewCount > 0 && rating > 0;
  const hasPhotos = photoCount > 0;
  const hasRecommendation = reviewCount > 0 && recommendationRate > 0;

  return (
    <section
      className="ui-surface overflow-hidden"
      aria-label="Resort Performance Ledger"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)]">
        {/* SEGMENT 1: RATING */}
        <Link
          href="/owner/reviews"
          prefetch={false}
          className="group p-5 sm:p-6 transition-colors hover:bg-[var(--color-bg)]"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="ui-feedback uppercase tracking-wider text-[var(--color-text-secondary)]">
              Guest Rating
            </span>
            <Star
              className="w-4 h-4"
              strokeWidth={1.75}
              style={{
                color: hasReviews ? 'var(--color-gold)' : 'var(--color-text-secondary)',
                fill: hasReviews ? 'var(--color-gold)' : 'transparent',
              }}
              aria-hidden="true"
            />
          </div>

          <div className="flex items-baseline gap-2">
            {hasReviews ? (
              <>
                <span className="text-[length:var(--font-h2)] font-bold text-[var(--color-title)] tabular-nums">
                  {rating.toFixed(1)}
                </span>
                <span className="ui-card-body">/ 5.0</span>
              </>
            ) : (
              <span className="ui-card-title">
                No reviews yet
              </span>
            )}
          </div>

          <p className="ui-card-body mt-1">
            {hasReviews
              ? `Based on ${reviewCount} verified review${reviewCount === 1 ? '' : 's'}`
              : 'Share your listing link to collect reviews'}
          </p>
        </Link>

        {/* SEGMENT 2: PHOTOS */}
        <Link
          href="/owner/beach"
          prefetch={false}
          className="group p-5 sm:p-6 transition-colors hover:bg-[var(--color-bg)]"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="ui-feedback uppercase tracking-wider text-[var(--color-text-secondary)]">
              Shoreline Gallery
            </span>
            <ImageIcon className="w-4 h-4 text-[var(--color-title)]" strokeWidth={1.75} aria-hidden="true" />
          </div>

          <div className="flex items-baseline gap-2">
            {hasPhotos ? (
              <span className="text-[length:var(--font-h2)] font-bold text-[var(--color-title)] tabular-nums">
                {photoCount}
              </span>
            ) : (
              <span className="ui-card-title">
                Add first photo
              </span>
            )}
            {hasPhotos && (
              <span className="ui-card-body">photos published</span>
            )}
          </div>

          <p className="ui-card-body mt-1">
            {hasPhotos ? 'Cottages, shore & drone views' : 'Photos help tourists plan their trip'}
          </p>
        </Link>

        {/* SEGMENT 3: HOURS */}
        <Link
          href="/owner/beach"
          prefetch={false}
          className="group p-5 sm:p-6 transition-colors hover:bg-[var(--color-bg)]"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="ui-feedback uppercase tracking-wider text-[var(--color-text-secondary)]">
              Daily Schedule
            </span>
            <Clock className="w-4 h-4 text-[var(--color-title)]" strokeWidth={1.75} aria-hidden="true" />
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="ui-card-title truncate">
              {openingHours || '8:00 AM – 6:00 PM'}
            </span>
          </div>

          <p className="ui-card-body mt-1">
            Standard day-tour operating schedule
          </p>
        </Link>

        {/* SEGMENT 4: RECOMMENDATION */}
        <Link
          href="/owner/reviews"
          prefetch={false}
          className="group p-5 sm:p-6 transition-colors hover:bg-[var(--color-bg)]"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="ui-feedback uppercase tracking-wider text-[var(--color-text-secondary)]">
              Recommendation
            </span>
            <ThumbsUp className="w-4 h-4 text-[var(--color-title)]" strokeWidth={1.75} aria-hidden="true" />
          </div>

          <div className="flex items-baseline gap-2">
            {hasRecommendation ? (
              <>
                <span className="text-[length:var(--font-h2)] font-bold text-[var(--color-title)] tabular-nums">
                  {recommendationRate}%
                </span>
                <span className="ui-feedback font-medium text-[var(--color-success)]">positive</span>
              </>
            ) : (
              <span className="ui-card-title">
                Awaiting visits
              </span>
            )}
          </div>

          <p className="ui-card-body mt-1">
            {hasRecommendation
              ? 'Visitors rating 4 stars or above'
              : 'Feedback appears as guests review'}
          </p>
        </Link>
      </div>
    </section>
  );
}
