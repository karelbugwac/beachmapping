'use client';

import Image from 'next/image';
import { Camera, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { OwnerCatalogCard } from '@/components/owner/catalog-card';

interface CottageCardProps {
  ownerDashboard?: boolean;
  name: string;
  imageUrl?: string | null;
  photoCount?: number;
  price?: string | null;
  priceSuffix?: string;
  capacity?: string | null;
  description?: string | null;
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function CottageCard({
  ownerDashboard = false,
  name,
  imageUrl,
  photoCount = 0,
  price,
  priceSuffix,
  capacity,
  description,
  onView,
  onEdit,
  onDelete,
}: CottageCardProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  if (ownerDashboard) {
    return (
      <OwnerCatalogCard
        name={name}
        imageUrl={imageUrl}
        photoCount={photoCount}
        price={price}
        priceSuffix={priceSuffix}
        infoLabel={capacity || ''}
        description={description}
        type="cottage"
        onView={onView}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    );
  }

  const imageFailed = Boolean(imageUrl && failedImageUrl === imageUrl);
  const canView = Boolean(onView);
  const shouldSkipOptimization = Boolean(
    imageUrl && (imageUrl.startsWith('data:') || imageUrl.startsWith('blob:'))
  );

  const viewButtonClasses = 'group flex min-w-0 w-full flex-1 flex-col sm:flex-row sm:items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer';
  const details = (
    <>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-1.5 sm:gap-2">
        <h3 className="min-w-0 flex-1 break-words ui-card-title">{name}</h3>
        {price && (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] px-2.5 py-0.5 text-[length:var(--font-label)] font-semibold text-[var(--color-title)]">
            ₱{price}{priceSuffix ? ` ${priceSuffix}` : ''}
          </span>
        )}
      </div>
      {capacity && (
        <p className="mt-1 break-words text-[length:var(--font-label)] font-medium text-[var(--field-focus)]">
          Capacity: {capacity}
        </p>
      )}
      {description && (
        <p className="mt-1 line-clamp-2 break-words text-[length:var(--font-feedback)] leading-snug text-[var(--color-text-secondary)]">
          {description}
        </p>
      )}
    </>
  );

  const mediaBox = (
    <span className="relative block h-44 w-full sm:h-auto sm:aspect-[4/3] sm:w-32 shrink-0 overflow-hidden rounded-xl bg-[var(--color-bg)]">
      {imageUrl && !imageFailed ? (
        <Image
          src={imageUrl}
          alt={name}
          fill
          unoptimized={shouldSkipOptimization}
          loading="lazy"
          quality={75}
          sizes="(max-width: 639px) 100vw, 128px"
          className="object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          onError={() => setFailedImageUrl(imageUrl)}
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center bg-[var(--color-bg)] text-[var(--color-text-secondary)]">
          <Camera className="h-6 w-6 sm:h-7 sm:w-7" />
        </span>
      )}
      {photoCount > 1 && (
        <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
          {photoCount} photos
        </span>
      )}
    </span>
  );

  return (
    <article className="group relative flex min-w-0 flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 sm:p-4 shadow-none transition hover:border-[var(--field-focus)]/50 hover:shadow-sm">
      {canView ? (
        <button type="button" onClick={onView} aria-label={`View photos of ${name}`} className={viewButtonClasses}>
          {mediaBox}
          <div className={`flex min-w-0 w-full flex-1 flex-col justify-center ${onEdit || onDelete ? 'pb-7' : ''}`}>
            {details}
          </div>
        </button>
      ) : (
        <div className="flex min-w-0 w-full flex-1 flex-col sm:flex-row sm:items-center gap-3">
          {mediaBox}
          <div className={`flex min-w-0 w-full flex-1 flex-col justify-center ${onEdit || onDelete ? 'pb-7' : ''}`}>
            {details}
          </div>
        </div>
      )}

      {(onEdit || onDelete) && (
        <div className="absolute bottom-2 right-2 flex items-center gap-1">
          {onEdit && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onEdit();
              }}
              title={`Edit ${name}`}
              aria-label={`Edit ${name}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-brand-navy-500 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:text-brand-teal-300 dark:hover:bg-neutral-800"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
              title={`Delete ${name}`}
              aria-label={`Delete ${name}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-rose-600 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
