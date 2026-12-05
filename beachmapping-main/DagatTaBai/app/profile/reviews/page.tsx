'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ReviewCard } from '@/components/review';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

export default function MyReviewsPage() {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);

  useEffect(() => {
    // 1. Get current session
    fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => {
        if (!data.user) {
          window.location.href = '/login?redirect=/profile/reviews';
          return;
        }

        // Fetch user reviews
        return fetch(`/api/profile/reviews?userId=${encodeURIComponent(data.user.id)}`);
      })
      .then((res) => (res ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setReviews(data);
        }
      })
      .catch(() => {
        // Safe fallback
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await fetch(`/api/profile/reviews?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // Offline fallback
    }
    setReviews((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto space-y-6 text-[var(--color-text)]">
      <Link
        href="/profile"
        className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--font-btn)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Profile</span>
      </Link>

      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] text-[var(--color-title)]">
            My Posted Reviews
          </h1>
          <p className="text-[length:var(--font-body)] text-[var(--color-text)] mt-1">
            Manage and view the reviews you&apos;ve shared with other visitors.
          </p>
        </div>
        <span className="ui-feedback px-3 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] shrink-0">
          {reviews.length} {reviews.length === 1 ? 'Review' : 'Reviews'}
        </span>
      </div>

      {loading ? (
        showSkeleton ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading your reviews">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="ui-card container-box space-y-2.5">
                <div className="skeleton h-4 w-40" />
                <div className="skeleton h-3.5 w-24" />
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-4/5" />
              </div>
            ))}
          </div>
        ) : null
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <div key={r.id} className="space-y-2">
              <div className="ui-label text-[var(--color-title)]">
                Review on{' '}
                <Link href={`/beaches/${r.beach_slug || r.beachid}`} className="underline">
                  {r.beachname || 'Beach Resort'}
                </Link>
              </div>
              <ReviewCard review={r} canDelete={true} onDelete={handleDelete} />
            </div>
          ))}

          {reviews.length === 0 && (
            <div className="ui-card py-12 text-center space-y-4">
              <p className="ui-card-body">You haven&apos;t posted any reviews yet.</p>
              <Link
                href="/map"
                className="btn-primary"
              >
                Explore Binongkalan, Catmon Beaches
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
