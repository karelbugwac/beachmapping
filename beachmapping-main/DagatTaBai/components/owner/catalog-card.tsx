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
      className={`group flex h-full min-h-[164px] min-w-0 items-stretch gap-3.5 rounded-[18px] border border-brand-sand-200 bg-white p-3 shadow-sm transition-[border-color,box-shadow] motion-reduce:transition-none dark:bg-neutral-950 ${
        onView ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-950' : ''
      } hover:border-brand-teal-400 hover:shadow-md dark:border-neutral-700 dark:hover:border-brand-teal-500`}
    >
      <span className="relative block aspect-[4/3] w-24 min-[400px]:w-32 shrink-0 self-center overflow-hidden rounded-xl bg-slate-100 dark:bg-neutral-800">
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
          <span className="absolute inset-0 flex items-center justify-center text-slate-500 dark:text-neutral-400">
            <Camera aria-hidden="true" className="h-6 w-6" />
          </span>
        )}
        {photoCount > 1 && (
          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2 py-1 text-[11px] font-semibold leading-none text-white">
            <Camera aria-hidden="true" className="h-3 w-3 shrink-0" />
            {photoCount} photos
          </span>
        )}
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 items-start justify-between gap-1.5">
          <h3 className="line-clamp-2 min-w-0 break-words text-base font-semibold leading-5 text-brand-navy-600 dark:text-brand-teal-300">
            {name}
          </h3>
          {type === 'cottage' && price?.trim() && (
            <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-sand-100 px-2.5 py-1 text-xs font-semibold text-brand-navy-700 dark:bg-brand-navy-800 dark:text-brand-sand-100">
              {formatPrice(price, priceSuffix)}
            </span>
          )}
        </div>

        <div className="min-w-0">
          {type === 'cottage' ? (
            infoLabel && (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-brand-teal-100 px-2.5 py-1 text-xs font-semibold text-brand-teal-700 dark:bg-brand-teal-700 dark:text-white">
                <UsersRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">{infoLabel}</span>
              </span>
            )
          ) : (
            infoLabel && (
              <span className="inline-flex max-w-full rounded-full bg-brand-teal-100 px-2.5 py-1 text-xs font-semibold text-brand-teal-700 dark:bg-brand-teal-700 dark:text-white">
                <span className="break-words">{infoLabel}</span>
              </span>
            )
          )}
        </div>

        {description?.trim() && (
          <p className="line-clamp-2 text-left text-sm leading-relaxed text-slate-500 dark:text-brand-sand-100">
            {description}
          </p>
        )}

        {type === 'facility' && fees.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5 min-[1024px]:grid-cols-3">
            {fees.map((fee, index) => {
              const isFree = fee.amount === null || fee.amount === 0;
              return (
                <div
                  key={`${fee.label}-${index}`}
                  className="min-w-0 rounded-lg bg-brand-sand-50 px-2 py-1.5 dark:bg-neutral-900"
                >
                  <div className="truncate text-xs leading-4 text-slate-500 dark:text-brand-sand-100">
                    {fee.label}
                  </div>
                  <div className={`truncate text-sm font-semibold ${isFree ? 'text-brand-navy-600 dark:text-brand-sand-100' : 'text-brand-navy-600 dark:text-brand-teal-200'}`}>
                    {formatFacilityFeeAmount(fee.amount)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-auto flex min-w-0 items-center justify-between gap-2 pt-1">
          <span className="min-w-0 truncate text-sm font-semibold text-brand-navy-600 dark:text-brand-teal-300">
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
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-brand-navy-600 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-500 motion-reduce:transition-none dark:bg-neutral-800 dark:text-brand-teal-200 dark:hover:bg-neutral-700"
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
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 motion-reduce:transition-none dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/60"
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
      className={`flex h-full min-h-[164px] min-w-0 items-stretch gap-3.5 rounded-[18px] border border-brand-sand-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-950 ${
        type === 'facility' ? 'min-h-[214px]' : ''
      }`}
    >
      <div className="aspect-[4/3] w-24 min-[400px]:w-32 shrink-0 self-center rounded-xl bg-slate-200 dark:bg-neutral-800" />
      <div className="flex min-w-0 flex-1 flex-col gap-3 py-1">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="h-10 w-3/5 rounded bg-slate-200 dark:bg-neutral-800" />
          {type === 'cottage' && <div className="h-6 w-2/5 shrink-0 rounded-full bg-slate-200 dark:bg-neutral-800" />}
        </div>
        <div className="h-6 w-2/5 rounded-full bg-slate-200 dark:bg-neutral-800" />
        <div className="space-y-1">
          <div className="h-4 w-full rounded bg-slate-100 dark:bg-neutral-900" />
          <div className="h-4 w-4/5 rounded bg-slate-100 dark:bg-neutral-900" />
        </div>
        {type === 'facility' && (
          <div className="grid grid-cols-2 gap-1.5 min-[1024px]:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="h-12 rounded-lg bg-brand-sand-50 dark:bg-neutral-900" />
            ))}
          </div>
        )}
        <div className="mt-auto flex justify-between">
          <div className="h-5 w-2/5 rounded bg-slate-200 dark:bg-neutral-800" />
          <div className="flex gap-1.5">
            <div className="h-10 w-10 rounded-xl bg-slate-200 dark:bg-neutral-800" />
            <div className="h-10 w-10 rounded-xl bg-slate-200 dark:bg-neutral-800" />
          </div>
        </div>
      </div>
    </div>
  );
}
