'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type TouchEvent as ReactTouchEvent } from 'react';
import Image from 'next/image';
import { Camera, ChevronLeft, ChevronRight, Tag, UsersRound, X } from 'lucide-react';
import { formatFacilityFeeAmount, type FacilityFeeItem } from '@/lib/utils/facility-pricing';

export interface CottagePhoto {
  id?: string;
  imageurl: string;
  storagepath?: string;
  sortorder?: number;
}

export interface PhotoViewerItem {
  name: string;
  photos: CottagePhoto[];
  description?: string | null;
  infoLabel?: string | null;
  capacity?: string | null;
  price?: string | null;
  priceUnit?: string;
  priceLabel?: string;
  feeItems?: FacilityFeeItem[];
}

interface PhotoViewerModalProps {
  item: PhotoViewerItem;
  initialPhotoIndex?: number;
  onClose: () => void;
}

function getPhotoKey(photo: CottagePhoto, index: number): string {
  return photo.id || photo.imageurl || String(index);
}

export function PhotoViewerModal({
  item,
  initialPhotoIndex = 0,
  onClose,
}: PhotoViewerModalProps) {
  const {
    name,
    photos,
    description,
    infoLabel,
    capacity,
    price,
    priceUnit = 'day',
    priceLabel = 'Rate',
    feeItems,
  } = item;
  const titleId = useId();
  const [selectedIndex, setSelectedIndex] = useState(() =>
    photos.length ? Math.min(Math.max(initialPhotoIndex, 0), photos.length - 1) : 0
  );
  const [loadedPhotos, setLoadedPhotos] = useState<Set<string>>(new Set());
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(new Set());
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);

  const modalRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const thumbnailRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swipeStartXRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  const hasMultiplePhotos = photos.length > 1;
  const selectedPhoto = photos[selectedIndex];
  const selectedPhotoKey = selectedPhoto ? getPhotoKey(selectedPhoto, selectedIndex) : '';
  const isCottage = feeItems === undefined && !infoLabel?.trim();

  const formattedRate = (() => {
    if (!price?.trim()) return '';
    if (price.toLowerCase() === 'free') return 'Free';
    const amountText = price.match(/-?\d[\d,]*(?:\.\d+)?/)?.[0]?.replace(/,/g, '');
    if (!amountText) return price;
    const amount = Number(amountText);
    if (!Number.isFinite(amount)) return price;
    return `₱${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 }).format(amount)}`;
  })();

  const capacityText = capacity?.trim() ? capacity : '';
  const hasNumericCapacity = /^\s*\d+(?:\s*[-–]\s*\d+)?\s*$/.test(capacityText);
  const showCapacitySuffix = Boolean(
    capacityText && !/\bguests?\b/i.test(capacityText)
  );
  const categoryLabel = isCottage ? 'Cottage' : (infoLabel?.trim() || 'Facility');
  const aboutLabel = isCottage ? 'About this cottage' : 'About this facility';

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    const frame = window.requestAnimationFrame(() => setEntered(true));

    return () => {
      window.cancelAnimationFrame(frame);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        requestClose();
        return;
      }
      if (event.key !== 'Tab' || !modalRef.current) return;

      const focusable = Array.from(modalRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ));
      if (!focusable.length) {
        event.preventDefault();
        modalRef.current.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  useEffect(() => {
    if (!hasMultiplePhotos) return;
    thumbnailRefs.current[selectedIndex]?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [hasMultiplePhotos, selectedIndex]);

  useEffect(() => {
    [photos[selectedIndex - 1], photos[selectedIndex + 1]].forEach((photo) => {
      if (!photo?.imageurl) return;
      const preloadedImage = new window.Image();
      preloadedImage.src = photo.imageurl;
    });
  }, [photos, selectedIndex]);

  function requestClose() {
    if (closing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onCloseRef.current();
      return;
    }
    setClosing(true);
    closeTimerRef.current = setTimeout(() => onCloseRef.current(), 200);
  }

  function goToPhoto(index: number) {
    if (index < 0 || index >= photos.length) return;
    setSelectedIndex(index);
  }

  function handleStageKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || !photos.length) return;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowLeft') nextIndex = Math.max(0, selectedIndex - 1);
    if (event.key === 'ArrowRight') nextIndex = Math.min(photos.length - 1, selectedIndex + 1);
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = photos.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    goToPhoto(nextIndex);
  }

  function handleTouchStart(event: ReactTouchEvent<HTMLDivElement>) {
    swipeStartXRef.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: ReactTouchEvent<HTMLDivElement>) {
    const startX = swipeStartXRef.current;
    const endX = event.changedTouches[0]?.clientX;
    swipeStartXRef.current = null;
    if (startX === null || endX === undefined || !hasMultiplePhotos) return;
    const delta = startX - endX;
    if (Math.abs(delta) < 48) return;
    goToPhoto(delta > 0 ? selectedIndex + 1 : selectedIndex - 1);
  }

  function markPhotoLoaded(photoKey: string) {
    setLoadedPhotos((current) => new Set(current).add(photoKey));
  }

  function markPhotoFailed(photoKey: string) {
    setFailedPhotos((current) => new Set(current).add(photoKey));
  }

  const feeTiles = feeItems?.length
    ? feeItems
    : !isCottage && formattedRate
      ? [{ label: 'Fee', amount: price?.toLowerCase() === 'free' ? null : price || null }]
      : [];
  const singleFee = feeTiles.length === 1;

  return (
    <div
      className={`fixed inset-0 z-[10010] flex items-center justify-center bg-black/50 p-4 transition-opacity duration-200 motion-reduce:transition-none ${
        entered && !closing ? 'opacity-100' : 'opacity-0'
      }`}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section
        ref={modalRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative mx-auto flex max-h-[92dvh] w-full max-w-4xl min-w-0 flex-col overflow-hidden rounded-[26px] bg-white shadow-[0_24px_70px_rgba(0,0,0,0.35)] outline-none transition-[transform,opacity] duration-200 motion-reduce:transition-none dark:bg-[var(--color-surface)] dark:border dark:border-[var(--color-border)] ${
          entered && !closing ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-2 scale-[0.98] opacity-0'
        }`}
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={requestClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-brand-sand-100 text-brand-navy-700 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-500 focus-visible:ring-offset-2 dark:bg-[var(--color-bg)] dark:text-[var(--color-title)] dark:border dark:border-[var(--color-border)] dark:focus-visible:ring-offset-[var(--color-surface)]"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>

        <div className="grid min-h-0 min-w-0 w-full flex-1 grid-cols-1 overflow-y-auto overscroll-contain lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-stretch lg:overflow-hidden">
          <div className="flex min-w-0 flex-col gap-2.5 bg-brand-sand-100 p-3.5 dark:bg-[var(--color-bg)] lg:min-h-0 lg:flex-row lg:items-stretch">
            <div
              ref={stageRef}
              role="region"
              aria-label={photos.length ? `${name} photo ${selectedIndex + 1} of ${photos.length}` : `${name} photos`}
              tabIndex={0}
              onKeyDown={handleStageKeyDown}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="relative flex min-h-[260px] sm:min-h-[300px] w-full min-w-0 flex-1 items-center justify-center overflow-hidden rounded-xl bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-teal-500 dark:bg-[var(--color-surface)] lg:min-h-[360px]"
            >
              {selectedPhoto ? (
                failedPhotos.has(selectedPhotoKey) || !selectedPhoto.imageurl ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[length:var(--font-card-body)] text-brand-navy-700 dark:text-[var(--color-text)]">
                    <Camera aria-hidden="true" className="h-8 w-8" />
                    <span>Photo unavailable</span>
                  </div>
                ) : (
                  <>
                    {!loadedPhotos.has(selectedPhotoKey) && (
                      <div
                        className="skeleton absolute inset-0 !rounded-none"
                        aria-hidden="true"
                      />
                    )}
                    <Image
                      key={selectedPhotoKey}
                      src={selectedPhoto.imageurl}
                      alt={`${name}, image ${selectedIndex + 1}`}
                      fill
                      unoptimized={selectedPhoto.imageurl.startsWith('data:') || selectedPhoto.imageurl.startsWith('blob:')}
                      loading="eager"
                      quality={85}
                      decoding="async"
                      sizes="(max-width: 1023px) calc(100vw - 48px), 540px"
                      className={`object-contain transition-opacity duration-200 motion-reduce:transition-none ${
                        loadedPhotos.has(selectedPhotoKey) ? 'opacity-100' : 'opacity-0'
                      }`}
                      onLoad={() => markPhotoLoaded(selectedPhotoKey)}
                      onError={() => markPhotoFailed(selectedPhotoKey)}
                    />
                  </>
                )
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[length:var(--font-card-body)] text-brand-navy-700 dark:text-[var(--color-text)]">
                  <Camera aria-hidden="true" className="h-8 w-8" />
                  <span>No photos yet</span>
                </div>
              )}

              {hasMultiplePhotos && (
                <>
                  <span className="absolute left-3 top-3 z-10 rounded-full bg-white px-3 py-1.5 text-[length:var(--font-card-body)] font-semibold text-brand-navy-700 shadow-sm">
                    {selectedIndex + 1} / {photos.length}
                  </span>
                  {selectedIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => goToPhoto(selectedIndex - 1)}
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-brand-navy-700 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-500"
                    >
                      <ChevronLeft aria-hidden="true" className="h-5 w-5" />
                    </button>
                  )}
                  {selectedIndex < photos.length - 1 && (
                    <button
                      type="button"
                      onClick={() => goToPhoto(selectedIndex + 1)}
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-brand-navy-700 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-500"
                    >
                      <ChevronRight aria-hidden="true" className="h-5 w-5" />
                    </button>
                  )}
                </>
              )}
            </div>

            {hasMultiplePhotos && (
              <div className="flex min-w-0 shrink-0 gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:h-auto lg:w-[68px] lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto">
                {photos.map((photo, index) => {
                  const photoKey = getPhotoKey(photo, index);
                  return (
                    <button
                      key={photoKey}
                      ref={(element) => { thumbnailRefs.current[index] = element; }}
                      type="button"
                      onClick={() => goToPhoto(index)}
                      aria-label={`Show photo ${index + 1}`}
                      aria-current={selectedIndex === index ? 'true' : undefined}
                      className={`relative aspect-[4/3] w-16 shrink-0 overflow-hidden rounded-none bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-500 lg:w-full ${
                        selectedIndex === index
                          ? 'border-2 border-brand-navy-500 opacity-100'
                          : 'border-2 border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      {failedPhotos.has(photoKey) || !photo.imageurl ? (
                        <span className="absolute inset-0 flex items-center justify-center text-brand-navy-700 dark:text-[var(--color-text)]">
                          <Camera aria-hidden="true" className="h-4 w-4" />
                        </span>
                      ) : (
                        <Image
                          src={photo.imageurl}
                          alt=""
                          fill
                          unoptimized={photo.imageurl.startsWith('data:') || photo.imageurl.startsWith('blob:')}
                          loading="lazy"
                          quality={75}
                          decoding="async"
                          sizes="68px"
                          className="object-cover"
                          onError={() => markPhotoFailed(photoKey)}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex min-h-0 min-w-0 flex-col gap-4 overflow-visible bg-white p-5 sm:p-6 sm:pt-7 dark:bg-[var(--color-surface)] lg:overflow-y-auto">
            <header className="sticky top-0 z-10 shrink-0 min-w-0 bg-white pr-12 dark:bg-[var(--color-surface)]">
              <p className="text-[length:var(--font-label)] font-semibold tracking-wide text-brand-teal-700 dark:text-brand-teal-300">
                {categoryLabel}
              </p>
              <h2
                id={titleId}
                className="mt-1 break-words text-[length:var(--font-h2)] font-semibold text-brand-navy-600 dark:text-[var(--color-title)]"
              >
                {name}
              </h2>
            </header>

            <div className="grid min-w-0 shrink-0 grid-cols-2 gap-2.5">
              {isCottage && formattedRate && (
                <div className={`${capacityText ? '' : 'col-span-2'} min-w-0 rounded-2xl border border-brand-sun-200 bg-brand-sun-50 p-3 dark:border-[var(--color-border)] dark:bg-[var(--color-bg)]`}>
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-sun-400 text-brand-navy-800">
                      <Tag aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[length:var(--font-label)] font-semibold text-slate-600 dark:text-[var(--color-text-secondary)]">{priceLabel}</p>
                      <p className="break-words text-[length:var(--font-h2)] font-semibold text-brand-navy-700 dark:text-[var(--color-title)]">{formattedRate}</p>
                      {priceUnit && formattedRate.toLowerCase() !== 'free' && (
                        <p className="text-[length:var(--font-label)] text-slate-600 dark:text-[var(--color-text-secondary)]">per {priceUnit}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {isCottage && capacityText && (
                <div className={`${formattedRate ? '' : 'col-span-2'} min-w-0 rounded-2xl border border-brand-teal-200 bg-brand-teal-50 p-3 dark:border-[var(--color-border)] dark:bg-[var(--color-bg)]`}>
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-teal-100 text-brand-teal-700">
                      <UsersRound aria-hidden="true" className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[length:var(--font-label)] font-semibold text-slate-600 dark:text-[var(--color-text-secondary)]">Good for</p>
                      <p className="break-words text-[length:var(--font-h2)] font-semibold text-brand-navy-700 dark:text-[var(--color-title)]">
                        {capacityText}
                        {hasNumericCapacity && <span className="sr-only"> guests</span>}
                      </p>
                      {showCapacitySuffix && (
                        <p className="text-[length:var(--font-label)] text-slate-600 dark:text-[var(--color-text-secondary)]">guests</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {!isCottage && feeTiles.map((fee, index) => (
                <div
                  key={`${fee.label}-${index}`}
                  className={`${singleFee ? 'col-span-2' : ''} min-w-0 rounded-2xl border border-brand-sun-200 bg-brand-sun-50 p-3 dark:border-[var(--color-border)] dark:bg-[var(--color-bg)]`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-sun-400 text-brand-navy-800">
                      {singleFee ? <Tag aria-hidden="true" className="h-4 w-4" /> : <Camera aria-hidden="true" className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-[length:var(--font-label)] font-semibold text-slate-600 dark:text-[var(--color-text-secondary)]">
                        {singleFee ? 'Fee' : fee.label}
                      </p>
                      <p className="break-words text-[length:var(--font-h2)] font-semibold text-brand-navy-700 dark:text-[var(--color-title)]">
                        {formatFacilityFeeAmount(fee.amount)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {description?.trim() && (
              <div className="min-w-0 border-t border-brand-sand-200 pt-4 dark:border-[var(--color-border)]">
                <p className="mb-2 text-[length:var(--font-label)] font-semibold tracking-wide text-slate-600 dark:text-[var(--color-text-secondary)]">
                  {aboutLabel}
                </p>
                <p className="break-words whitespace-pre-line text-left text-[length:var(--font-body)] leading-relaxed text-slate-600 dark:text-[var(--color-text)]">
                  {description}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {photos.length > 0 ? `Photo ${selectedIndex + 1} of ${photos.length}` : ''}
        </div>
      </section>
    </div>
  );
}
