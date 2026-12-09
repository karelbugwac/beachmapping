'use client';

import Image from 'next/image';
import { Camera, Pencil, Trash2, UsersRound } from 'lucide-react';
import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { FacilityFeeItem } from '@/lib/utils/facility-pricing';
import { formatFacilityFeeAmount } from '@/lib/utils/facility-pricing';

interface OwnerCatalogCardProps {
  name: string;
  imageUrl?: string | null;
  photoCount?: number;
  description?: string | null;
  type: 'cottage' | 'facility';
  infoLabel: string;
  price?: string | null;
  priceSuffix?: string;
  fees?: FacilityFeeItem[];
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

function formatPrice(price: string, suffix?: string): string {
  const trimmedPrice = price.trim();
  const numericPrice = trimmedPrice
    .replace(/^(?:₱|PHP|P)\s*/i, '')
    .replace(/,/g, '')
    .trim();
  const amount = /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(numericPrice)
    ? Number(numericPrice)
    : Number.NaN;
  const formattedPrice = Number.isFinite(amount)
    ? `₱${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 }).format(amount)}`
    : trimmedPrice;

  return suffix ? `${formattedPrice} ${suffix}` : formattedPrice;
}

export function OwnerCatalogCard({
  name,
  imageUrl,
  photoCount = 0,
  description,
  type,
  infoLabel,
  price,
  priceSuffix,
  fees = [],
  onView,
  onEdit,
  onDelete,
}: OwnerCatalogCardProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const imageFailed = Boolean(imageUrl && failedImageUrl === imageUrl);
  const hasPhotos = photoCount > 0;

  const handleCardKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || !onView) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onView();
    }
  };

  const handleActionClick = (
    event: MouseEvent<HTMLButtonElement>,
    action: (() => void) | undefined,
  ) => {
    event.stopPropagation();
    action?.();
  };

  return (
    <article
      role={onView ? 'button' : undefined}
      tabIndex={onView ? 0 : undefined}
      onClick={onView}
      onKeyDown={handleCardKeyDown}
      aria-label={onView ? `View details for ${name}` : undefined}
      className={`group ui-card flex h-full min-h-[164px] min-w-0 items-stretch gap-3.5 p-3 shadow-2xs transition-[border-color,box-shadow] motion-reduce:transition-none ${
        onView ? 'cursor-pointer hover:border-[var(--field-focus)] hover:shadow-md' : ''
      }`}
    >
      <span className="relative block aspect-[4/3] w-24 min-[400px]:w-32 shrink-0 self-center overflow-hidden rounded-xl bg-[var(--color-bg)]">
        {imageUrl && !imageFailed ? (
          <Image
            src={imageUrl}
            alt=""
            aria-hidden="true"
            fill
            unoptimized
            loading="lazy"
            sizes="(max-width: 399px) 96px, 128px"
            className="pointer-events-none object-contain"
            onError={() => setFailedImageUrl(imageUrl)}
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[var(--color-text-secondary)]">
            <Camera aria-hidden="true" className="h-6 w-6" />
          </span>
        )}
        {photoCount > 1 && (
          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-1 text-[length:var(--font-feedback)] font-semibold leading-none text-white">
            <Camera aria-hidden="true" className="h-3 w-3 shrink-0" />
            {photoCount} photos
          </span>
        )}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 items-start justify-between gap-1.5">
          <h3 className="ui-card-title line-clamp-2 min-w-0 break-words">
            {name}
          </h3>
          {type === 'cottage' && price?.trim() && (
            <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[length:var(--font-feedback)] font-medium text-[var(--color-title)]">
              {formatPrice(price, priceSuffix)}
            </span>
          )}
        </div>

        <div className="min-w-0">
          {type === 'cottage' ? (
            infoLabel && (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[length:var(--font-feedback)] font-medium text-[var(--color-title)]">
                <UsersRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">{infoLabel}</span>
              </span>
            )
          ) : (
            infoLabel && (
              <span className="inline-flex max-w-full rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1 text-[length:var(--font-feedback)] font-medium text-[var(--color-title)]">
                <span className="break-words">{infoLabel}</span>
              </span>
            )
          )}
        </div>

        {description?.trim() && (
          <p className="line-clamp-2 text-left ui-card-body">
            {description}
          </p>
        )}

        {type === 'facility' && fees.length > 0 && (
          <div className="grid min-w-0 grid-cols-1 gap-1.5 min-[480px]:grid-cols-2 min-[1024px]:grid-cols-3">
            {fees.map((fee, index) => (
              <div
                key={`${fee.label}-${index}`}
                className="min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1.5"
              >
                <div className="truncate text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                  {fee.label}
                </div>
                <div className="truncate text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                  {formatFacilityFeeAmount(fee.amount)}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-auto flex min-w-0 items-center justify-between gap-2 pt-1">
          <span className="min-w-0 truncate text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
            {hasPhotos ? 'View photos ›' : 'View details ›'}
          </span>
          {(onEdit || onDelete) && (
            <div className="flex shrink-0 items-center gap-1.5">
              {onEdit && (
                <button
                  type="button"
                  onClick={(event) => handleActionClick(event, onEdit)}
                  title={`Edit ${name}`}
                  aria-label={`Edit ${name}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)] transition-colors hover:border-[var(--field-focus)] cursor-pointer"
                >
                  <Pencil aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={(event) => handleActionClick(event, onDelete)}
                  title={`Delete ${name}`}
                  aria-label={`Delete ${name}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)] transition-opacity hover:opacity-85 cursor-pointer"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function OwnerCatalogCardSkeleton({ type }: { type: 'cottage' | 'facility' }) {
  return (
    <div
      aria-hidden="true"
      className={`ui-card flex h-full min-h-[164px] min-w-0 items-stretch gap-3.5 p-3 ${
        type === 'facility' ? 'min-h-[214px]' : ''
      }`}
    >
      <div className="skeleton aspect-[4/3] w-24 min-[400px]:w-32 shrink-0 self-center !rounded-xl" />
      <div className="flex min-w-0 flex-1 flex-col gap-3 py-1">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="skeleton h-6 w-3/5" />
          {type === 'cottage' && <div className="skeleton h-6 w-1/4 shrink-0 !rounded-full" />}
        </div>
        <div className="skeleton h-5 w-2/5 !rounded-full" />
        <div className="space-y-1.5">
          <div className="skeleton h-3.5 w-full" />
          <div className="skeleton h-3.5 w-4/5" />
        </div>
        {type === 'facility' && (
          <div className="grid min-w-0 grid-cols-1 gap-1.5 min-[480px]:grid-cols-2 min-[1024px]:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="skeleton h-12 !rounded-lg" />
            ))}
          </div>
        )}
        <div className="mt-auto flex justify-between">
          <div className="skeleton h-5 w-2/5" />
          <div className="flex gap-1.5">
            <div className="skeleton h-11 w-11 !rounded-xl" />
            <div className="skeleton h-11 w-11 !rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
