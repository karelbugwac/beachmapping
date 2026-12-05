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

  const viewButtonClasses = 'group flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:focus-visible:ring-brand-teal-400';
  const details = (
    <>
      <div className="flex min-w-0 items-start justify-between gap-1.5 sm:gap-2">
        <h3 className="min-w-0 truncate text-[length:var(--font-h3)] font-bold text-slate-900 dark:text-white">{name}</h3>
        {price && (
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[length:var(--font-label)] font-bold text-brand-navy-500 dark:bg-neutral-800 dark:text-brand-teal-300">
            ₱{price}{priceSuffix ? ` ${priceSuffix}` : ''}
          </span>
        )}
      </div>
      {capacity && (
        <p className="mt-0.5 truncate text-[length:var(--font-label)] font-medium text-brand-navy-500 dark:text-brand-navy-300">
          Capacity: {capacity}
        </p>
      )}
      {description && (
        <p className="mt-0.5 line-clamp-2 text-justify text-[length:var(--font-feedback)] leading-snug text-slate-500 dark:text-neutral-400">
          {description}
        </p>
      )}
    </>
  );

  return (
    <article className="group relative flex min-h-[110px] sm:min-h-[130px] items-center gap-2.5 sm:gap-3 rounded-2xl border border-slate-200 bg-white p-2.5 sm:p-3 shadow-none transition hover:border-brand-navy-500/35 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-brand-teal-600/40">
      {canView ? (
        <button type="button" onClick={onView} aria-label={`View photos of ${name}`} className={viewButtonClasses}>
          <span className="relative block aspect-[4/3] w-20 sm:w-32 shrink-0 overflow-hidden rounded-xl">
            {imageUrl && !imageFailed ? (
              <>
                <Image
                  src={imageUrl}
                  alt=""
                  aria-hidden="true"
                  fill
                  unoptimized
                  loading="lazy"
                  sizes="(max-width: 640px) 80px, 128px"
                  className="pointer-events-none scale-110 object-cover blur-xl brightness-90"
                />
                <Image
                  src={imageUrl}
                  alt={name}
                  fill
                  unoptimized
                  loading="lazy"
                  sizes="(max-width: 640px) 80px, 128px"
                  className="relative z-10 object-contain"
                  onError={() => setFailedImageUrl(imageUrl)}
                />
              </>
            ) : (
              <span className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-400 dark:bg-neutral-800">
                <Camera className="h-5 w-5 sm:h-7 sm:w-7" />
              </span>
            )}
            {photoCount > 1 && (
              <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                {photoCount} photos
              </span>
            )}
          </span>
          <div className={`flex min-h-[90px] sm:min-h-[104px] min-w-0 flex-1 flex-col justify-center ${onEdit || onDelete ? 'pb-7' : ''}`}>
            {details}
          </div>
        </button>
      ) : (
        <>
          <span className="relative block aspect-[4/3] w-20 sm:w-32 shrink-0 overflow-hidden rounded-xl">
            {imageUrl && !imageFailed ? (
              <>
                <Image
                  src={imageUrl}
                  alt=""
                  aria-hidden="true"
                  fill
                  unoptimized
                  loading="lazy"
                  sizes="(max-width: 640px) 80px, 128px"
                  className="pointer-events-none scale-110 object-cover blur-xl brightness-90"
                />
                <Image
                  src={imageUrl}
                  alt={name}
                  fill
                  unoptimized
                  loading="lazy"
                  sizes="(max-width: 640px) 80px, 128px"
                  className="relative z-10 object-contain"
                  onError={() => setFailedImageUrl(imageUrl)}
                />
              </>
            ) : (
              <span className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-400 dark:bg-neutral-800">
                <Camera className="h-5 w-5 sm:h-7 sm:w-7" />
              </span>
            )}
            {photoCount > 1 && (
              <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                {photoCount} photos
              </span>
            )}
          </span>
          <div className={`flex min-h-[90px] sm:min-h-[104px] min-w-0 flex-1 flex-col justify-center ${onEdit || onDelete ? 'pb-7' : ''}`}>
            {details}
          </div>
        </>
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
