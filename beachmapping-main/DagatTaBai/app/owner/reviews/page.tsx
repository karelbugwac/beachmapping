'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Star,
  Users,
  ThumbsUp,
  ExternalLink,
  Flag,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { maskReviewerName } from '@/lib/utils/mask-reviewer-name';
import { useRealtimeSync, notifyRealtimeSync } from '@/lib/realtime-sync';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

interface OwnerReviewItem {
  id: string;
  rating: number;
  comment: string;
  createdat: string;
  user_name: string;
}

interface ReviewAnalyticsData {
  beach: {
    id: string;
    name: string;
    slug: string;
  } | null;
  totalReviews: number;
  averageRating: number;
  recommendationRate: number;
  distribution: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
  percentages: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
  reviews: OwnerReviewItem[];
}

export default function OwnerReviewsPage() {
  const [data, setData] = useState<ReviewAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [error, setError] = useState<string | null>(null);
  const [selectedRatingFilter, setSelectedRatingFilter] = useState<number | 'all'>('all');

  // Floating Toast State (Centered, green for success, red for error, 5s duration, NO "x")
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Reporting State
  const [reportingReview, setReportingReview] = useState<OwnerReviewItem | null>(null);
  const [reportCategory, setReportCategory] = useState('False or misleading information');
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Automatic data loader (No manual refresh button)
  const fetchAnalytics = (showLoader = false) => {
    if (showLoader) setLoading(true);
    fetch('/api/owner/reviews', { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load review analytics');
        return res.json();
      })
      .then((json: ReviewAnalyticsData) => {
        setData(json);
      })
      .catch((err) => {
        console.error(err);
        setError('Could not connect to live reviews database.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const initialLoad = window.setTimeout(() => fetchAnalytics(), 0);
    return () => {
      window.clearTimeout(initialLoad);
    };
  }, []);

  useRealtimeSync(() => {
    fetchAnalytics(false);
  });

  const handleOpenReportModal = (review: OwnerReviewItem) => {
    setReportingReview(review);
    setReportCategory('False or misleading information');
    setReportReason('');
    setReportError('');
  };

  const handleCloseReportModal = () => {
    setReportingReview(null);
    setReportReason('');
    setReportError('');
  };

  const handleSubmitReviewReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingReview) return;

    if (reportReason.trim().length < 10) {
      setReportError('Please describe the reason in at least 10 characters.');
      return;
    }

    setSubmittingReport(true);
    try {
      const fullReason = `[Category: ${reportCategory}] ${reportReason.trim()}`;
      const response = await fetch('/api/owner/reviews/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId: reportingReview.id, reason: fullReason }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Could not send report.');
      }

      handleCloseReportModal();
      notifyRealtimeSync('reviews');
      setToast({
        type: 'success',
        message: 'Submitted successfully!',
      });
    } catch (reportError: unknown) {
      setToast({ type: 'error', message: 'Submission failed.' });
    } finally {
      setSubmittingReport(false);
    }
  };

  if (loading) {
    if (!showSkeleton) {
      return <div className="min-h-[60vh]" aria-hidden="true" />;
    }
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-16" aria-busy="true" aria-label="Loading visitor reviews">
        <div className="space-y-2">
          <div className="skeleton h-8 w-56" />
          <div className="skeleton h-4 w-72 max-w-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="ui-card container-box space-y-2.5">
              <div className="skeleton h-4 w-28" />
              <div className="skeleton h-8 w-20" />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="ui-card container-box space-y-2.5">
              <div className="skeleton h-4 w-44" />
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const beachName = data?.beach?.name || 'Your Resort';
  const totalReviews = data?.totalReviews || 0;
  const avg = data?.averageRating || 0;
  const recommendationRate = data?.recommendationRate || 0;
  const dist = data?.distribution || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const pct = data?.percentages || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const allReviews = data?.reviews || [];

  const filteredReviews =
    selectedRatingFilter === 'all'
      ? allReviews
      : allReviews.filter((r) => r.rating === selectedRatingFilter);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      
      {/* ── Floating Message Banner (Centered, solid green/red, white text, 5s duration, NO "x") ── */}
      {toast && (
        <div
          className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-6 py-3.5 rounded-full shadow-2xl max-w-[90vw] animate-in fade-in slide-in-from-top-4 duration-300 text-white font-medium text-xs sm:text-sm tracking-wide ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-white flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ── Top Header ── */}
      <div className="pb-3 border-b border-[var(--color-border)]">
        <div>
          <h1 className="tracking-tight">
            Guest Reviews &amp; Feedback
          </h1>
          <p className="mt-1">
            Verified visitor ratings and genuine experiences for <strong className="text-[var(--color-title)]">{beachName}</strong>.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 ui-feedback-error rounded-2xl">
          {error}
        </div>
      )}

      {/* ── 1. Top Analytics KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Average Rating Card */}
        <div className="ui-card p-6 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="ui-label">Average Rating</span>
            <div className="w-9 h-9 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-gold)]">
              <Star className="w-4 h-4 fill-current" aria-hidden="true" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tabular-nums text-[var(--color-title)]">
              {avg > 0 ? avg.toFixed(1) : '0.0'}
            </span>
            <span className="ui-feedback text-[var(--color-text-secondary)]">/ 5.0</span>
          </div>
          <div className="flex items-center gap-1 pt-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                aria-hidden="true"
                className={`w-3.5 h-3.5 ${
                  s <= Math.round(avg)
                    ? 'text-[var(--color-gold)] fill-current'
                    : 'text-[var(--color-border)]'
                }`}
              />
            ))}
            <span className="ui-feedback text-[var(--color-text-secondary)] ml-1.5">
              {totalReviews > 0 ? `${totalReviews} total rating${totalReviews > 1 ? 's' : ''}` : 'No ratings yet'}
            </span>
          </div>
        </div>

        {/* Total Reviews Card */}
        <div className="ui-card p-6 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="ui-label">Verified Reviews</span>
            <div className="w-9 h-9 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-title)]">
              <Users className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tabular-nums text-[var(--color-title)]">
              {totalReviews}
            </span>
            <span className="ui-feedback text-[var(--color-text-secondary)]">submissions</span>
          </div>
          <p className="ui-card-body pt-1">
            From verified tourists visiting Binongkalan, Catmon
          </p>
        </div>

        {/* Recommendation Rate Card */}
        <div className="ui-card p-6 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="ui-label">Recommendation</span>
            <div className="w-9 h-9 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] flex items-center justify-center text-[var(--color-title)]">
              <ThumbsUp className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-bold tabular-nums text-[var(--color-title)]">
              {recommendationRate}%
            </span>
            <span className="ui-feedback text-[var(--color-text-secondary)]">positive</span>
          </div>
          <p className="ui-card-body pt-1">
            Rated 4 or 5 stars by guests
          </p>
        </div>
      </div>

      {/* ── 2. Rating Breakdown Bar Chart & Filter Pills ── */}
      <div className="ui-card p-6 sm:p-8 space-y-6 shadow-2xs">
        <div>
          <h2 className="ui-card-title">
            Rating Distribution
          </h2>
          <p className="ui-card-body mt-0.5">
            Filter customer reviews by specific star rating.
          </p>
        </div>

        {/* Rating Breakdown Bars */}
        <div className="space-y-2 w-full">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = (dist as any)[star] || 0;
            const percentage = (pct as any)[star] || 0;
            return (
              <div key={star} className="flex items-center gap-3 text-[length:var(--font-feedback)]">
                <span className="w-12 font-semibold text-[var(--color-title)] flex items-center gap-1">
                  <span>{star}</span>
                  <Star className="w-3 h-3 text-[var(--color-gold)] fill-current" aria-hidden="true" />
                </span>
                <div className="flex-1 h-2 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--color-gold)] rounded-full transition-all duration-300"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
                <span className="w-10 text-right font-medium text-[var(--color-text-secondary)] tabular-nums">
                  {count}
                </span>
              </div>
            );
          })}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2">
          <button
            type="button"
            onClick={() => setSelectedRatingFilter('all')}
            className={`min-h-11 px-4 py-2 rounded-xl text-[length:var(--font-button)] font-medium border transition-colors cursor-pointer ${
              selectedRatingFilter === 'all'
                ? 'border-[var(--field-focus)] bg-[var(--color-bg)] text-[var(--color-title)] font-semibold'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--field-focus)]'
            }`}
          >
            All Reviews ({totalReviews})
          </button>
          {[5, 4, 3, 2, 1].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSelectedRatingFilter(s)}
              className={`min-h-11 px-4 py-2 rounded-xl text-[length:var(--font-button)] font-medium border transition-colors inline-flex items-center gap-1 cursor-pointer ${
                selectedRatingFilter === s
                  ? 'border-[var(--field-focus)] bg-[var(--color-bg)] text-[var(--color-title)] font-semibold'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--field-focus)]'
              }`}
            >
              <span>{s}</span>
              <Star className="w-3.5 h-3.5 fill-[var(--color-gold)] text-[var(--color-gold)]" aria-hidden="true" />
              <span>({(dist as any)[s] || 0})</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── 3. Reviews Feed List ── */}
      <div className="space-y-4">
        <h2 className="ui-card-title">
          Visitor Submissions ({filteredReviews.length})
        </h2>

        {filteredReviews.length > 0 ? (
          <div className="divide-y divide-[var(--color-border)]">
            {filteredReviews.map((r) => {
              const formattedDate = r.createdat
                ? new Date(r.createdat).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : 'Recent';

              return (
                <div
                  key={r.id}
                  className="py-5 first:pt-2 last:pb-0 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-gold)] flex items-center justify-center shrink-0">
                        <Star className="w-4 h-4 fill-current" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                            {maskReviewerName(r.user_name)}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[length:var(--font-feedback)] font-medium bg-[var(--color-surface)] text-[var(--color-title)] border border-[var(--color-border)]">
                            Verified Guest
                          </span>
                        </div>
                        <span className="ui-feedback text-[var(--color-text-secondary)]">
                          {formattedDate}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 self-start sm:self-auto">
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            aria-hidden="true"
                            className={`w-3.5 h-3.5 ${
                              i < r.rating ? 'fill-[var(--color-gold)] text-[var(--color-gold)]' : 'text-[var(--color-border)]'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Report Review Button */}
                      <button
                        type="button"
                        onClick={() => handleOpenReportModal(r)}
                        className="inline-flex min-h-11 items-center gap-1 px-2 text-[length:var(--font-feedback)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] transition-colors cursor-pointer"
                        title="Report review to municipal admin"
                      >
                        <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Report</span>
                      </button>
                    </div>
                  </div>

                  <p className="ui-card-body pl-11">
                    {r.comment}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 text-center space-y-1.5">
            <span className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)]">
              <Users aria-hidden="true" className="h-5 w-5" />
            </span>
            {allReviews.length === 0 ? (
              <>
                <h3 className="ui-card-title">
                  No guest reviews posted yet
                </h3>
                <p className="mx-auto max-w-md ui-card-body">
                  When tourists visit your beach and leave reviews, they will automatically appear here.
                </p>
              </>
            ) : (
              <>
                <h3 className="ui-card-title">
                  No reviews match this filter
                </h3>
                <p className="ui-card-body">
                  Select another star rating or view all reviews.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── MODAL: REPORT REVIEW TO ADMIN ── */}
      {reportingReview && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="ui-modal p-6 sm:p-8 max-w-lg w-full space-y-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="report-review-title">
            <div>
              <h3 id="report-review-title" className="ui-modal-title">
                Report Review to Municipal Admin
              </h3>
              <p className="ui-modal-body mt-1">
                If you believe this review violates Dagat Ta Bai community guidelines or contains false claims, submit an investigation request.
              </p>
            </div>

            <form onSubmit={handleSubmitReviewReport} className="space-y-4">
              <div className="space-y-1">
                <label className="ui-label">
                  Violation Category *
                </label>
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value)}
                  className="ui-field"
                >
                  <option value="False or misleading information">False or misleading information</option>
                  <option value="Harassment, profanity, or defamatory content">Harassment, profanity, or defamatory content</option>
                  <option value="Fake review / Competitor sabotage">Fake review / Competitor sabotage</option>
                  <option value="Content unrelated to resort experience">Content unrelated to resort experience</option>
                  <option value="Other guideline violation">Other guideline violation</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="ui-label">
                  Reason for Investigation *
                </label>
                <textarea
                  rows={3}
                  value={reportReason}
                  onChange={(e) => {
                    setReportReason(e.target.value);
                    if (e.target.value.trim().length >= 10) setReportError('');
                  }}
                  placeholder="Explain why this review should be moderated (minimum 10 characters)..."
                  className={`ui-field ${reportError ? '!border-[var(--color-danger)]' : ''}`}
                />
                {reportError && (
                  <p role="alert" className="ui-feedback-error rounded-lg px-3 py-1.5">{reportError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={handleCloseReportModal}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="btn-primary"
                >
                  {submittingReport ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
