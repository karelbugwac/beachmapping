'use client';

import Image from 'next/image';
import { Camera, Pencil, Trash2 } from 'lucide-react';
import type { FacilityRate } from '@/lib/db/beaches';
import { getFacilityCategoryLabel, getFacilityCategoryTextColor } from '@/lib/utils/facility-categories';
import { formatFacilityFeeAmount, getFacilityFeeItems } from '@/lib/utils/facility-pricing';
import { OwnerCatalogCard } from '@/components/owner/catalog-card';

export interface FacilityCardPhoto {
  id?: string;
  imageurl: string;
  storagepath?: string;
  sortorder?: number;
}

interface FacilityCardProps {
  ownerDashboard?: boolean;
  photoCount?: number;
  name: string;
  category: string;
  imageUrl?: string | null;
  description?: string | null;
  basePrice?: string | null;
  rates?: FacilityRate[];
  editable?: boolean;
  neutralCategoryBadge?: boolean;
  onView: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function FacilityCard({
  ownerDashboard = false,
  photoCount = 0,
  name,
  category,
  imageUrl,
  description,
  basePrice,
  rates = [],
  editable = false,
  neutralCategoryBadge = false,
  onView,
  onEdit,
  onDelete,
}: FacilityCardProps) {
  const feeItems = getFacilityFeeItems(rates.length ? rates : basePrice);

  if (ownerDashboard) {
    return (
      <OwnerCatalogCard
        name={name}
        imageUrl={imageUrl}
        photoCount={photoCount}
        description={description}
        type="facility"
        infoLabel={getFacilityCategoryLabel(category)}
        fees={feeItems}
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    );
  }

  const shouldSkipOptimization = Boolean(
    imageUrl && (imageUrl.startsWith('data:') || imageUrl.startsWith('blob:'))
  );

  return (
    <article className="flex min-w-0 flex-col gap-0 ui-card p-3.5 sm:p-4">
      <div className="flex min-w-0 flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onView}
          aria-label={`View ${name}`}
          className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-[var(--field-focus)] cursor-pointer"
        >
          <span className="relative h-44 w-full sm:h-[88px] sm:w-[120px] shrink-0 overflow-hidden rounded-xl bg-[var(--color-bg)]">
            {imageUrl ? (
              <Image
                src={imageUrl}
                alt={name}
                fill
                unoptimized={shouldSkipOptimization}
                loading="lazy"
                quality={75}
                sizes="(max-width: 639px) 100vw, 120px"
                className="object-cover"
              />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-[var(--color-text-secondary)]">
                <Camera className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
              </span>
            )}
          </span>
          <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <span className={`max-w-full break-words text-[length:var(--font-label)] font-semibold ${
              neutralCategoryBadge
                ? 'text-[var(--color-title)]'
                : getFacilityCategoryTextColor(category)
            }`}>
              {getFacilityCategoryLabel(category)}
            </span>
            <span className="w-full break-words ui-card-title">
              {name}
            </span>
            {description && (
              <span className="line-clamp-2 w-full break-words ui-card-body">
                {description}
              </span>
            )}
          </span>
        </button>

        {editable && (
          <div className="flex shrink-0 items-center justify-end gap-1">
            {onEdit && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onEdit();
                }}
                aria-label={`Edit ${name}`}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--color-title)] transition hover:bg-[var(--color-bg)]"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete();
                }}
                aria-label={`Delete ${name}`}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-[var(--color-danger)] transition hover:bg-[var(--color-danger-bg)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {feeItems.length > 0 && (
        <div className="mt-3 border-t border-[var(--color-border)] pt-3">
          <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(90px,1fr))] gap-2">
            {feeItems.map((item, index) => {
              const isFree = item.amount === null || item.amount === 0;
              return (
                <div key={`${item.label}-${index}`} className="rounded-lg bg-[var(--color-bg)] px-3 py-2 border border-[var(--color-border)] min-w-0">
                  <div className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)] break-words">{item.label}</div>
                  <div className={`text-[length:var(--font-card-body)] font-semibold break-words ${isFree ? 'text-[var(--color-title)]' : 'text-[var(--color-title)]'}`}>
                    {formatFacilityFeeAmount(item.amount)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}
