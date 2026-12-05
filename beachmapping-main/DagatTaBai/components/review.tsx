import React from 'react';
import Image from 'next/image';
import { Trash2 } from 'lucide-react';
import { TestimonialCard } from '@/components/ui/testimonial-card';

interface ReviewCardItem {
  id: string;
  rating: number;
  comment: string;
  createdat?: string;
  user_name?: string;
  photos?: string[];
  review_type?: string;
}

interface ReviewCardProps {
  review: ReviewCardItem;
  canDelete?: boolean;
  onDelete?: (id: string) => void;
}

export function ReviewCard({ review, canDelete = false, onDelete }: ReviewCardProps) {
  const formattedDate = review.createdat
    ? new Date(review.createdat).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'Recent';

  const badgeText = review.review_type
    ? review.review_type.replace(/_/g, ' ')
    : 'Verified Visitor';

  return (
    <TestimonialCard
      authorName={review.user_name || 'Verified Visitor'}
      badgeLabel={badgeText}
      rating={review.rating}
      comment={review.comment}
      dateLabel={formattedDate}
      dateTime={review.createdat}
      actionSlot={
        canDelete ? (
          <button
            type="button"
            onClick={() => onDelete?.(review.id)}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] transition-colors cursor-pointer"
            title="Delete review"
            aria-label="Delete review"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        ) : undefined
      }
      mediaSlot={
        review.photos && review.photos.length > 0 ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {review.photos.map((photoUrl, index) => (
              <div
                key={index}
                className="relative w-20 h-20 rounded-md overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg)]"
              >
                <Image
                  src={photoUrl}
                  alt={`Review photo ${index + 1}`}
                  fill
                  quality={100}
                  className="object-cover"
                  sizes="80px"
                />
              </div>
            ))}
          </div>
        ) : undefined
      }
    />
  );
}
