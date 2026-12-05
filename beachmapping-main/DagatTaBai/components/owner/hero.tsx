'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { MapPin, Camera, ExternalLink, Sparkles } from 'lucide-react';
import type { BeachRecord } from '@/lib/db/beaches';

interface BeachHeroProps {
  beach: BeachRecord | null;
  loading?: boolean;
}

export function BeachHero({ beach, loading = false }: BeachHeroProps) {
  const isConfigured = Boolean(beach && beach.name);
  const displayName = isConfigured ? beach!.name : 'Set up your beach';
  const displayLocation = isConfigured ? beach!.location : 'Barangay Binongkalan, Catmon, Cebu';
  const coverImage = beach?.cover_image;
  const profileImage = beach?.profile_image;
  const publicSlug = beach?.slug || beach?.id;

  return (
    <section
      className="relative rounded-2xl overflow-hidden border border-[var(--color-border)] bg-[var(--color-surface)] transition-all"
      aria-label="Beach Overview and Identity"
    >
      {/* 1. COVER BANNER */}
      <div className="relative w-full aspect-[21/9] min-h-[180px] sm:min-h-[220px] max-h-[320px] overflow-hidden bg-[var(--color-bg)]">
        {coverImage ? (
          <>
            <Image
              src={coverImage}
              alt={displayName}
              fill
              priority
              className="object-cover"
              sizes="(max-width: 1440px) 100vw, 1400px"
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(180deg, rgba(20, 70, 121, 0.05) 0%, rgba(20, 70, 121, 0.35) 60%, rgba(20, 70, 121, 0.78) 100%)',
              }}
            />
          </>
        ) : (
          <div className="w-full h-full flex flex-col justify-end p-6 bg-[var(--color-bg)]">
            <svg
              className="w-full h-24 text-[var(--color-border)]"
              viewBox="0 0 1200 120"
              preserveAspectRatio="none"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M0 40C150 70 350 20 500 50C650 80 850 30 1000 60C1100 80 1170 65 1200 60V120H0V40Z"
                fill="currentColor"
                fillOpacity="0.35"
              />
              <path
                d="M0 65C180 95 380 45 540 75C700 105 880 55 1040 85C1120 100 1170 90 1200 85V120H0V65Z"
                fill="currentColor"
                fillOpacity="0.55"
              />
              <path
                d="M0 85C200 110 400 70 600 95C800 120 1000 80 1200 100V120H0V85Z"
                fill="var(--color-surface)"
              />
            </svg>
          </div>
        )}

        {/* Floating action on cover */}
        <div className="absolute top-4 right-4 z-10">
          <Link
            href="/owner/beach"
            className="btn-secondary min-h-11 bg-[var(--color-surface)]/95"
          >
            <Camera className="w-4 h-4 text-[var(--color-title)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Change cover</span>
          </Link>
        </div>
      </div>

      {/* 2. IDENTITY BAR */}
      <div className="px-6 sm:px-8 pb-6 pt-0">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 -mt-12 sm:-mt-14">
          {/* Left: Overlapping round logo + Title */}
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4 text-center sm:text-left">
            {/* Round Resort Badge / Logo */}
            <div
              className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-4 border-[var(--color-surface)] bg-[var(--color-bg)] shadow-sm flex-shrink-0 flex items-center justify-center"
            >
              {profileImage ? (
                <Image
                  src={profileImage}
                  alt={displayName}
                  fill
                  className="object-cover"
                  sizes="112px"
                />
              ) : (
                <span className="text-[length:var(--font-h2)] font-bold text-[var(--color-title)]">
                  {displayName.charAt(0)}
                </span>
              )}
            </div>

            {/* Name, Location & Badge */}
            <div className="pb-1 sm:pb-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h2 className="text-[length:var(--font-h1)] font-bold leading-tight text-[var(--color-title)]">
                  {displayName}
                </h2>

                {isConfigured && (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded ui-feedback uppercase border border-dashed border-[var(--color-border)] text-[var(--color-title)]"
                    title="Verified local Binongkalan, Catmon beach resort operator"
                  >
                    <span>Verified Operator</span>
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center sm:justify-start gap-1.5 ui-card-body">
                <MapPin className="w-4 h-4 text-[var(--color-title)] flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{displayLocation}</span>
                <span>&bull;</span>
                <span>Philippines</span>
              </div>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center justify-center sm:justify-end gap-3 pb-2">
            <Link
              href="/owner/beach"
              prefetch={false}
              className="btn-primary gap-2"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{isConfigured ? 'Edit profile & photos' : 'Configure your beach'}</span>
            </Link>

            {isConfigured && publicSlug && (
              <Link
                href={`/beaches/${publicSlug}`}
                prefetch={false}
                target="_blank"
                className="btn-secondary gap-1.5"
              >
                <span>Preview public page</span>
                <ExternalLink className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
