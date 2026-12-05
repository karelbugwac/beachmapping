'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import { maskReviewerName } from '@/lib/utils/mask-reviewer-name';
import { notifyRealtimeSync, useRealtimeSync } from '@/lib/realtime-sync';

interface PlatformReview {
  id: string;
  user_name: string;
  profileimageurl?: string | null;
  user_role?: string;
  rating: number;
  comment: string;
  createdat: string;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Needs Improvement',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export default function PlatformFeedbackPage() {
  const [reviews, setReviews] = useState<PlatformReview[]>([]);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | 5 | 4 | 3 | 2 | 1>('all');

  const loadFeedback = async (silent = false) => {
    try {
      const [reviewsResponse, sessionResponse] = await Promise.all([
        fetch('/api/platform-feedback', { cache: 'no-store' }),
        fetch('/api/auth/session', { cache: 'no-store' }),
      ]);
      if (!reviewsResponse.ok) throw new Error('Could not load platform feedback.');
      const data = await reviewsResponse.json();
      setReviews(Array.isArray(data) ? data : []);
      const session = await sessionResponse.json();
      setSignedIn(Boolean(session.user));
    } catch (error: unknown) {
      if (!silent) {
        showToast(error instanceof Error ? error.message : 'Could not load feedback.', 'error');
      }
    }
  };

  useEffect(() => {
    void loadFeedback(false);
  }, []);

  useRealtimeSync(() => {
    void loadFeedback(true);
  });

  // Handle star clicking and toggling:
  // If the user clicks the current rating, it unselects down to value - 1 (min 1 star).
  // If user clicks another star, it sets to that star.
  const handleStarClick = (value: number) => {
    if (rating === value) {
      setRating(Math.max(1, value - 1));
    } else {
      setRating(value);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const response = await fetch('/api/platform-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, comment }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not submit feedback.');
      setReviews((current) => [data, ...current]);
      setComment('');
      notifyRealtimeSync('feedback');
      showToast('Feedback submitted successfully!', 'success');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not submit feedback.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered reviews by rating category
  const filteredReviews = useMemo(() => {
    if (activeCategory === 'all') return reviews;
    return reviews.filter((r) => Math.round(r.rating) === activeCategory);
  }, [reviews, activeCategory]);

  const activeDisplayRating = hoverRating !== null ? hoverRating : rating;

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <div className="mx-auto max-w-4xl space-y-8 px-7 py-12 sm:px-8">
        <header className="space-y-1 text-center">
          <h1 className="ui-section-title">
            Platform Feedback
          </h1>
          <p className="ui-body text-[var(--color-text-secondary)]">
            Share your experience using Dagat Ta Bai.
          </p>
        </header>

        {signedIn ? (
          <form onSubmit={submit} className="ui-card p-5 sm:p-6 space-y-5">
            <fieldset>
              <div className="flex flex-wrap items-center gap-3 mb-2">
                <legend className="ui-label">
                  Your rating
                </legend>
                <span className="text-[length:var(--font-label)] font-semibold text-[var(--color-title)]">
                  {activeDisplayRating} {activeDisplayRating === 1 ? 'Star' : 'Stars'} &bull; {RATING_LABELS[activeDisplayRating]}
                </span>
              </div>

              <div
                className="flex items-center gap-1.5"
                role="radiogroup"
                aria-label="Platform rating"
                onMouseLeave={() => setHoverRating(null)}
              >
                {[1, 2, 3, 4, 5].map((value) => {
                  const isLit = value <= activeDisplayRating;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={rating === value}
                      aria-label={`${value} stars`}
                      onClick={() => handleStarClick(value)}
                      onMouseEnter={() => setHoverRating(value)}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer"
                      title={`Rate ${value} star${value > 1 ? 's' : ''}`}
                    >
                      <Star
                        className={`h-7 w-7 transition-colors duration-150 ${
                          isLit ? 'fill-[var(--color-gold)] text-[var(--color-gold)]' : 'text-[var(--color-border)]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="block space-y-2">
              <span className="ui-label block">Your feedback</span>
              <textarea
                required
                minLength={5}
                maxLength={2000}
                rows={4}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Tell us what you liked, what can be improved, or suggestions for the platform..."
                className="ui-field rounded-2xl"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary rounded-full"
            >
              {submitting ? 'Submitting...' : 'Submit feedback'}
            </button>
          </form>
        ) : null}

        {/* Platform Feedback Categories & Feed */}
        <section className="space-y-6" aria-label="Platform feedback list">
          <div className="flex w-full gap-2 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {(['all', 5, 4, 3, 2, 1] as const).map((cat) => {
              const count = cat === 'all'
                ? reviews.length
                : reviews.filter((r) => Math.round(r.rating) === cat).length;
              const isSelected = activeCategory === cat;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`shrink-0 min-h-11 snap-start whitespace-nowrap rounded-full border px-3 py-2 text-[length:var(--font-button)] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 sm:flex-1 sm:snap-none ${
                    isSelected
                      ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] ring-2 ring-[var(--field-focus)]/20'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
                  }`}
                >
                  <span>{cat === 'all' ? 'All' : `${cat} Star${cat > 1 ? 's' : ''}`}</span>
                  <span className="text-[length:var(--font-label)] opacity-75">
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          {filteredReviews.length === 0 ? (
            <div className="py-14 flex flex-col items-center justify-center text-center space-y-2">
              <Star className="w-8 h-8 text-[var(--color-text-secondary)] opacity-50 stroke-1" />
              <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                No ratings yet
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredReviews.map((review) => (
                <article
                  key={review.id}
                  className="ui-card space-y-2 p-4"
                >
                  <div className="flex items-center justify-between gap-4 text-[length:var(--font-card-body)]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[length:var(--font-card-body)] font-bold text-[var(--color-title)]">
                        {review.user_name?.trim().charAt(0).toUpperCase() || 'U'}
                        {review.profileimageurl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={review.profileimageurl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 h-full w-full object-cover"
                            onError={(event) => {
                              event.currentTarget.style.display = 'none';
                            }}
                          />
                        )}
                      </div>
                      <span className="truncate font-semibold text-[var(--color-title)]">
                        {maskReviewerName(review.user_name)}
                      </span>
                    </div>

                    <div
                      className="flex items-center gap-1"
                      aria-label={`${review.rating} out of 5 stars`}
                    >
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < review.rating
                              ? 'fill-[var(--color-gold)] text-[var(--color-gold)]'
                              : 'text-[var(--color-border)]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <p className="whitespace-pre-line ui-card-body text-[var(--color-text)]">
                    {review.comment}
                  </p>

                  <time className="block text-[length:var(--font-label)] text-[var(--color-text-secondary)]" dateTime={review.createdat}>
                    {new Date(review.createdat).toLocaleDateString()}
                  </time>
                </article>
              ))}
            </div>
          )}
        </section>

        {!signedIn && (
          <div className="flex justify-center pb-4">
            <Link
              href="/register"
              className="btn-primary rounded-full !px-8"
            >
              Sign up to submit feedback
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
