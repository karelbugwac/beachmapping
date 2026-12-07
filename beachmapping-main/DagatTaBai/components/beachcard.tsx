'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Star, MapPin, Clock, ArrowRight } from 'lucide-react';
import type { BeachRecord } from '@/lib/db/beaches';

function parseOpeningHoursForCard(openingHours: string | Record<string, string>): string {
  if (typeof openingHours === 'string') {
    return openingHours;
  }
  if (typeof openingHours === 'object' && openingHours !== null) {
    const hours = Object.values(openingHours).filter(h => h && h !== 'CLOSE');
    if (hours.length > 0) {
      return String(hours[0]); // Show first available day's hours
    }
    return 'Closed';
  }
  return 'Not set';
}

export function BeachCard({ beach }: { beach: BeachRecord | { id: string; slug?: string; name: string; location: string; description: string; cover_image?: string | null; cover_image_position?: string; averagerating: number; activities?: string[]; amenities?: string[]; openinghours: string | Record<string, string> } }) {
  return (
    <div className="ui-card shadow-2xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between group">
      <div>
        {/* Cover Image */}
        <div className="relative h-48 sm:h-52 w-full bg-[var(--color-bg)] overflow-hidden">
          {beach.cover_image ? (
            <Image
              src={beach.cover_image}
              alt={beach.name}
              fill
              quality={100}
              className="object-cover md:group-hover:scale-105 transition-transform duration-300"
              style={{ objectPosition: beach.cover_image_position || '50% 50%' }}
              sizes="(max-width: 768px) 120vw, (max-width: 1200px) 50vw, 33vw"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[var(--color-text-secondary)] text-[length:var(--font-card-body)]">
              No image available
            </div>
          )}

          {/* Rating Badge */}
          <div className="absolute top-3 right-3 bg-[var(--color-surface)] border border-[var(--color-border)] px-2.5 py-1 rounded-full text-[length:var(--font-feedback)] font-medium text-[var(--color-title)] flex items-center gap-1 shadow-2xs">
            <Star className="w-3.5 h-3.5 fill-[var(--color-gold)] text-[var(--color-gold)]" aria-hidden="true" />
            <span>{beach.averagerating.toFixed(1)}</span>
          </div>
        </div>

        {/* Card Content */}
        <div className="container-box space-y-3">
          <div>
            <h3 className="ui-card-title line-clamp-1">
              {beach.name}
            </h3>
            <div className="flex items-center text-[length:var(--font-card-body)] text-[var(--color-text-secondary)] mt-1">
              <MapPin className="w-3.5 h-3.5 mr-1 flex-shrink-0" aria-hidden="true" />
              <span className="truncate">{beach.location}</span>
            </div>
          </div>

          <p className="ui-card-body line-clamp-2 text-justify">
            {beach.description}
          </p>

          {/* Amenities & Activities Pills */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {beach.activities?.slice(0, 2).map((act: string) => (
              <span
                key={act}
                className="px-2.5 py-0.5 rounded-full text-[length:var(--font-feedback)] font-medium bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)]"
              >
                {act}
              </span>
            ))}
            {beach.amenities?.slice(0, 1).map((amen: string) => (
              <span
                key={amen}
                className="px-2.5 py-0.5 rounded-full text-[length:var(--font-feedback)] font-medium bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)]"
              >
                {amen}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Info & Action */}
      <div className="px-4 md:px-6 lg:px-8 pb-4 md:pb-6 lg:pb-8 pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-[length:var(--font-card-body)] text-[var(--color-text-secondary)] min-w-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{parseOpeningHoursForCard(beach.openinghours)}</span>
        </div>

        <Link
          href={`/beaches/${beach.slug || beach.id}`}
          className="btn-secondary !min-h-11 !px-3.5 !py-1.5 shrink-0"
        >
          <span>Details</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
