'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { CottagePhoto } from './cottagephotos';

interface PhotoLightboxProps {
  photos: CottagePhoto[];
  index: number;
  name: string;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const TAP_SLOP = 6;

export function PhotoLightbox({ photos, index, name, onClose, onIndexChange }: PhotoLightboxProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [loaded, setLoaded] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onCloseRef = useRef(onClose);
  const onIndexChangeRef = useRef(onIndexChange);

  const photo = photos[index];
  const hasMultiple = photos.length > 1;
  const zoomed = scale > 1.01;

  useEffect(() => {
    onCloseRef.current = onClose;
    onIndexChangeRef.current = onIndexChange;
  }, [onClose, onIndexChange]);

  const resetZoom = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= photos.length) return;
      resetZoom();
      setLoaded(false);
      onIndexChangeRef.current(next);
    },
    [photos.length, resetZoom]
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo(index - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goTo(index + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [goTo, index]);

  // Zoom resets inside goTo() whenever the photo changes

  const clampOffset = useCallback(
    (x: number, y: number, s: number) => {
      const el = containerRef.current;
      if (!el || s <= 1.01) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      const maxX = (rect.width * (s - 1)) / 2;
      const maxY = (rect.height * (s - 1)) / 2;
      return {
        x: Math.min(Math.max(x, -maxX), maxX),
        y: Math.min(Math.max(y, -maxY), maxY),
      };
    },
    []
  );

  const applyZoom = useCallback(
    (nextScale: number, focalX?: number, focalY?: number) => {
      const clamped = Math.min(Math.max(nextScale, MIN_SCALE), MAX_SCALE);
      setScale((prev) => {
        if (clamped === prev) return prev;
        if (clamped === 1 || !focalX || !focalY) {
          setOffset({ x: 0, y: 0 });
          return clamped;
        }
        // Keep the point under the cursor stationary while zooming
        const el = containerRef.current;
        const rect = el?.getBoundingClientRect();
        if (!rect) return clamped;
        const cx = focalX - rect.left - rect.width / 2;
        const cy = focalY - rect.top - rect.height / 2;
        const ratio = clamped / prev;
        setOffset((o) => {
          const nx = cx - (cx - o.x) * ratio;
          const ny = cy - (cy - o.y) * ratio;
          return clampOffset(nx, ny, clamped);
        });
        return clamped;
      });
    },
    [clampOffset]
  );

  const onWheel = useCallback(
    (event: React.WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY < 0 ? 1.25 : 0.8;
      applyZoom(scale * delta, event.clientX, event.clientY);
    },
    [applyZoom, scale]
  );

  const onDoubleClick = useCallback(
    (event: React.MouseEvent) => {
      if (zoomed) {
        applyZoom(1);
      } else {
        applyZoom(2.5, event.clientX, event.clientY);
      }
    },
    [applyZoom, zoomed]
  );

  const onPointerDown = useCallback((event: React.PointerEvent) => {
    containerRef.current?.setPointerCapture?.(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 1) {
      dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
    } else if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        distance: Math.hypot(a.x - b.x, a.y - b.y),
        scale,
      };
      dragRef.current = null;
    }
  }, [scale]);

  const onPointerMove = useCallback(
    (event: React.PointerEvent) => {
      if (!pointersRef.current.has(event.pointerId)) return;
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (pinchRef.current && pointersRef.current.size >= 2) {
        const [a, b] = Array.from(pointersRef.current.values());
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchRef.current.distance > 0) {
          applyZoom(pinchRef.current.scale * (distance / pinchRef.current.distance));
        }
        return;
      }

      const drag = dragRef.current;
      if (!drag || !zoomed) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.abs(dx) > TAP_SLOP || Math.abs(dy) > TAP_SLOP) drag.moved = true;
      drag.x = event.clientX;
      drag.y = event.clientY;
      setOffset((o) => clampOffset(o.x + dx, o.y + dy, scale));
    },
    [applyZoom, clampOffset, scale, zoomed]
  );

  const onPointerUp = useCallback(
    (event: React.PointerEvent) => {
      pointersRef.current.delete(event.pointerId);
      if (pointersRef.current.size < 2) pinchRef.current = null;
      if (pointersRef.current.size === 0) {
        const drag = dragRef.current;
        dragRef.current = null;
        // Tap (no drag) toggles zoom on touch devices; mouse uses click/dblclick
        if (drag && !drag.moved && event.pointerType !== 'mouse' && photo?.imageurl) {
          applyZoom(zoomed ? 1 : 2.5, event.clientX, event.clientY);
        }
      }
    },
    [applyZoom, photo, zoomed]
  );

  if (!photo?.imageurl) return null;

  const photoKey = photo.id || photo.imageurl;
  const isBlob = photo.imageurl.startsWith('data:') || photo.imageurl.startsWith('blob:');

  return (
    <div
      className="fixed inset-0 z-[10020] flex flex-col bg-black/90 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${name} photos`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <span className="text-[length:var(--font-button)] font-medium text-white/80">
          {index + 1} / {photos.length}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Stage */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        {hasMultiple && index > 0 && (
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            aria-label="Previous photo"
            className="absolute left-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {hasMultiple && index < photos.length - 1 && (
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label="Next photo"
            className="absolute right-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}

        <div
          ref={containerRef}
          className={`relative flex h-full w-full items-center justify-center ${
            zoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
          }`}
          style={{ touchAction: zoomed ? 'none' : 'pan-y' }}
          onWheel={onWheel}
          onDoubleClick={onDoubleClick}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {!loaded && (
            <div className="absolute inset-0 animate-pulse bg-white/5" aria-hidden="true" />
          )}
          <Image
            key={photoKey}
            src={photo.imageurl}
            alt={`${name}, image ${index + 1}`}
            fill
            unoptimized={isBlob}
            draggable={false}
            quality={90}
            sizes="100vw"
            className={`object-contain transition-opacity duration-200 ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              transitionProperty: zoomed ? 'none' : 'opacity',
            }}
            onLoad={() => setLoaded(true)}
          />
        </div>
      </div>

      {/* Bottom thumbnails */}
      {hasMultiple && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-4 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {photos.map((thumb, i) => {
            const thumbKey = thumb.id || thumb.imageurl || String(i);
            const active = i === index;
            return (
              <button
                key={thumbKey}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Show photo ${i + 1}`}
                aria-current={active ? 'true' : undefined}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg transition ${
                  active
                    ? 'ring-2 ring-white opacity-100'
                    : 'opacity-60 hover:opacity-100'
                }`}
              >
                {thumb.imageurl ? (
                  <Image
                    src={thumb.imageurl}
                    alt=""
                    fill
                    unoptimized={thumb.imageurl.startsWith('data:') || thumb.imageurl.startsWith('blob:')}
                    loading="lazy"
                    quality={60}
                    sizes="80px"
                    className="object-cover"
                  />
                ) : (
                  <span className="absolute inset-0 bg-white/10" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
