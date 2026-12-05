'use client';

import React from 'react';
import { Star } from 'lucide-react';

interface TestimonialCardProps {
  authorName: string;
  badgeLabel?: string;
  rating: number;
  comment?: string | null;
  dateLabel?: string;
  dateTime?: string;
  avatarUrl?: string | null;
  actionSlot?: React.ReactNode;
  mediaSlot?: React.ReactNode;
  className?: string;
}

export function TestimonialCard({
  authorName,
  badgeLabel = 'Verified Visitor',
  rating,
  comment,
  dateLabel,
  dateTime,
  avatarUrl,
  actionSlot,
  mediaSlot,
  className = '',
}: TestimonialCardProps) {
  const initial = authorName?.trim().charAt(0).toUpperCase() || 'V';
  const clampedRating = Math.max(0, Math.min(5, Math.round(rating)));

  return (
    <article
      className={`testimonial-card flex flex-col justify-between gap-4 ${className}`.trim()}
    >
      <div className="relative z-10 space-y-4">
        {/* Header: Avatar + Name + Badge + Optional Action */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="testimonial-avatar">
              <span className="text-xs font-semibold select-none">{initial}</span>
              {avatarUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="testimonial-name truncate">{authorName}</div>
              {badgeLabel && (
                <span className="testimonial-badge">{badgeLabel}</span>
              )}
            </div>
          </div>

          {actionSlot && <div className="shrink-0">{actionSlot}</div>}
        </div>

        {/* 5-Star Rating Row */}
        <div
          className="testimonial-stars"
          aria-label={`${clampedRating} out of 5 stars`}
        >
          {[0, 1, 2, 3, 4].map((index) => (
            <Star
              key={index}
              aria-hidden="true"
              className={`w-3.5 h-3.5 ${
                index < clampedRating
                  ? 'fill-[#fabd4a] text-[#fabd4a]'
                  : 'fill-transparent text-[#CBD5E1] dark:text-white/20'
              }`}
            />
          ))}
        </div>

        {/* Quote Copy */}
        {comment && (
          <p className="testimonial-quote break-words [overflow-wrap:anywhere]">
            {comment}
          </p>
        )}

        {mediaSlot}
      </div>

      {dateLabel && (
        <div className="relative z-10 mt-auto space-y-2.5 pt-1">
          <div className="testimonial-divider" />
          <time className="testimonial-date block" dateTime={dateTime}>
            {dateLabel}
          </time>
        </div>
      )}
    </article>
  );
}
