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
    return (
      <div className="pt-36 pb-24 flex flex-col items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand-navy-500 border-t-transparent dark:border-brand-teal-400" />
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

      {/* ── Top Header (Clean corporate style, No View Public Page) ── */}
      <div className="pb-3 border-b border-slate-200 dark:border-neutral-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-navy-500 dark:text-brand-teal-300 tracking-tight font-sans">
            Guest Reviews &amp; Feedback
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-neutral-400 mt-1 font-medium">
            Verified visitor ratings and genuine experiences for <strong>{beachName}</strong>.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-2xl text-xs font-medium text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      {/* ── 1. Top Analytics KPI Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Average Rating Card */}
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl border border-slate-200/90 dark:border-neutral-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-neutral-400">Average Rating</span>
            <div className="w-9 h-9 rounded-full bg-brand-sun-50 dark:bg-brand-navy-900/60 flex items-center justify-center text-brand-navy-700">
              <Star className="w-4.5 h-4.5 fill-brand-sun-500" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-brand-navy-500 dark:text-brand-teal-300">
              {avg > 0 ? avg.toFixed(1) : '0.0'}
            </span>
            <span className="text-xs font-semibold text-slate-400 dark:text-neutral-500">/ 5.0</span>
          </div>
          <div className="flex items-center gap-1 pt-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                className={`w-3.5 h-3.5 ${
                  s <= Math.round(avg)
                    ? 'text-brand-sun-700 fill-brand-sun-400'
                    : 'text-slate-200 dark:text-neutral-700'
                }`}
              />
            ))}
            <span className="text-[11px] text-slate-500 dark:text-neutral-400 ml-1.5 font-medium">
              {totalReviews > 0 ? `${totalReviews} total rating${totalReviews > 1 ? 's' : ''}` : 'No ratings yet'}
            </span>
          </div>
        </div>

        {/* Total Reviews Card */}
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl border border-slate-200/90 dark:border-neutral-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-neutral-400">Verified Reviews</span>
            <div className="w-9 h-9 rounded-full bg-brand-navy-50 dark:bg-brand-navy-900/60 flex items-center justify-center text-brand-navy-500 dark:text-brand-teal-300">
              <Users className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-brand-navy-500 dark:text-brand-teal-300">
              {totalReviews}
            </span>
            <span className="text-xs font-semibold text-slate-400 dark:text-neutral-500">submissions</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-neutral-400 pt-1 font-medium">
            From verified tourists visiting Catmon
          </p>
        </div>

        {/* Recommendation Rate Card */}
        <div className="bg-white dark:bg-neutral-900 p-6 rounded-2xl border border-slate-200/90 dark:border-neutral-800 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-neutral-400">Recommendation</span>
            <div className="w-9 h-9 rounded-full bg-brand-teal-50 dark:bg-brand-teal-700/20 flex items-center justify-center text-brand-teal-700 dark:text-brand-teal-300">
              <ThumbsUp className="w-4.5 h-4.5" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-brand-navy-500 dark:text-brand-navy-300">
              {recommendationRate}%
            </span>
            <span className="text-xs font-semibold text-slate-400 dark:text-neutral-500">positive</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-neutral-400 pt-1 font-medium">
            Rated 4 or 5 stars by guests
          </p>
        </div>
      </div>

      {/* ── 2. Rating Breakdown Bar Chart & Oblong Filter Pills ── */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-slate-200/90 dark:border-neutral-800 p-6 sm:p-8 space-y-6 shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300 font-sans">
            Rating Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Filter customer reviews by specific star rating.
          </p>
        </div>

        {/* Rating Breakdown Bars */}
        <div className="space-y-2 w-full">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = (dist as any)[star] || 0;
            const percentage = (pct as any)[star] || 0;
            return (
              <div key={star} className="flex items-center gap-3 text-xs">
                <span className="w-12 font-bold text-slate-600 dark:text-neutral-300 flex items-center gap-1">
                  <span>{star}</span>
                  <Star className="w-3 h-3 text-brand-navy-700 fill-brand-sun-500" />
                </span>
                <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full bg-brand-sun-400 rounded-full transition-all duration-500"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
                <span className="w-10 text-right font-semibold text-slate-500 dark:text-neutral-400">
                  {count}
                </span>
              </div>
            );
          })}
        </div>

        {/* Oblong Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2">
          <button
            type="button"
            onClick={() => setSelectedRatingFilter('all')}
            className={`px-5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
              selectedRatingFilter === 'all'
                ? 'bg-brand-navy-500 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 hover:bg-slate-200 dark:hover:bg-neutral-700'
            }`}
          >
            All Reviews ({totalReviews})
          </button>
          {[5, 4, 3, 2, 1].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSelectedRatingFilter(s)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition-all inline-flex items-center gap-1 cursor-pointer ${
                selectedRatingFilter === s
                  ? 'bg-brand-navy-500 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300 hover:bg-slate-200 dark:hover:bg-neutral-700'
              }`}
            >
              <span>{s}</span>
              <Star className="w-3 h-3 fill-brand-sun-400 text-brand-sun-700" />
              <span>({(dist as any)[s] || 0})</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── 3. Reviews Feed List (Unboxed, clean divider list with Star icon) ── */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300 font-sans">
          Visitor Submissions ({filteredReviews.length})
        </h2>

        {filteredReviews.length > 0 ? (
          <div className="divide-y divide-slate-200 dark:divide-neutral-800">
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
                      <div className="w-8 h-8 rounded-full bg-brand-sun-50 dark:bg-brand-navy-900/60 text-brand-navy-700 flex items-center justify-center shrink-0">
                        <Star className="w-4 h-4 fill-brand-sun-400 text-brand-sun-700" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {maskReviewerName(r.user_name)}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-navy-50 dark:bg-brand-navy-900/40 text-brand-navy-500 dark:text-brand-teal-300 border border-brand-navy-200 dark:border-brand-navy-900">
                            Verified Guest
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 dark:text-neutral-500 font-medium">
                          {formattedDate}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 self-start sm:self-auto">
                      <div className="flex items-center gap-1 text-brand-sun-700">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < r.rating ? 'fill-brand-sun-400 text-brand-sun-700' : 'text-slate-200 dark:text-neutral-700'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Report Review Button */}
                      <button
                        type="button"
                        onClick={() => handleOpenReportModal(r)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                        title="Report review to municipal admin"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Report</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-neutral-300 leading-relaxed pl-11">
                    {r.comment}
                  </p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-12 text-center space-y-1.5">
            <span className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-[#FAF6EE] text-[#124067] dark:bg-neutral-800 dark:text-[#FBC256]">
              <Users aria-hidden="true" className="h-5 w-5" />
            </span>
            {allReviews.length === 0 ? (
              <>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  No guest reviews posted yet
                </h3>
                <p className="mx-auto max-w-md text-sm text-slate-600 dark:text-neutral-400">
                  When tourists visit your beach and leave reviews, they will automatically appear here.
                </p>
              </>
            ) : (
              <>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  No reviews match this filter
                </h3>
                <p className="text-sm text-slate-600 dark:text-neutral-400">
                  Select another star rating or view all reviews.
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── MODAL: REPORT REVIEW TO ADMIN ── */}
      {reportingReview && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 max-w-lg w-full space-y-5 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div>
              <h3 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300 font-sans">
                Report Review to Municipal Admin
              </h3>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                If you believe this review violates Dagat Ta Bai community guidelines or contains false claims, submit an investigation request.
              </p>
            </div>

            <form onSubmit={handleSubmitReviewReport} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
                  Violation Category *
                </label>
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value)}
                  className="w-full rounded-full border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 py-2.5 px-4 text-xs text-slate-900 dark:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 focus:border-brand-navy-500"
                >
                  <option value="False or misleading information">False or misleading information</option>
                  <option value="Harassment, profanity, or defamatory content">Harassment, profanity, or defamatory content</option>
                  <option value="Fake review / Competitor sabotage">Fake review / Competitor sabotage</option>
                  <option value="Content unrelated to resort experience">Content unrelated to resort experience</option>
                  <option value="Other guideline violation">Other guideline violation</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-neutral-300">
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
                  className={`w-full rounded-2xl border bg-white dark:bg-neutral-950 p-3 text-xs text-slate-900 dark:text-white placeholder:italic focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 transition-all ${
                    reportError ? 'border-red-500' : 'border-slate-300 dark:border-neutral-700 focus:border-brand-navy-500'
                  }`}
                />
                {reportError && (
                  <p className="text-[11px] text-red-500 font-medium pl-2">{reportError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={handleCloseReportModal}
                  className="rounded-full px-5 py-2 text-xs font-bold text-slate-600 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="rounded-full px-6 py-2 bg-brand-navy-500 hover:bg-brand-navy-600 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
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
