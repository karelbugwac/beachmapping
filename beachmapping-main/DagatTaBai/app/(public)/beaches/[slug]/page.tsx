'use client';

import React, { useEffect, useState, use } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Clock,
  MapPin,
  Star,
  ChevronLeft,
  Phone,
  Mail,
  ExternalLink,
  Images,
  Home,
  Info,
  Compass,
  Navigation,
  MessageSquare,
  Ticket,
  Calendar,
  Route,
  Sun,
} from 'lucide-react';
import type { BeachRecord } from '@/lib/db/beaches';
import { VirtualTourModal } from '@/components/vtmodal';
import { PhotoViewerModal, type PhotoViewerItem } from '@/components/cottages/cottagephotos';
import { CottageCard } from '@/components/cottages/cottagecard';
import { FacilityCard } from '@/components/facilitycard';
import { getFacilityCategoryLabel } from '@/lib/utils/facility-categories';
import { TestimonialCard } from '@/components/ui/testimonial-card';
import { formatOpeningHoursGroups } from '@/lib/utils/opening-status';
import { getFacilityFeeItems } from '@/lib/utils/facility-pricing';
import { maskReviewerName } from '@/lib/utils/mask-reviewer-name';
import { showToast } from '@/components/ui/feedback-toasts';
import { useRealtimeSync, notifyRealtimeSync } from '@/lib/realtime-sync';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

interface ResortRuleItem {
  id: string;
  type: 'do' | 'dont';
  title: string;
  description: string;
  category: string;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Needs Improvement',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

function parseResortRules(value: string | null): ResortRuleItem[] {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((rule): rule is ResortRuleItem =>
      typeof rule === 'object'
      && rule !== null
      && 'id' in rule
      && typeof rule.id === 'string'
      && 'type' in rule
      && (rule.type === 'do' || rule.type === 'dont')
      && 'title' in rule
      && typeof rule.title === 'string'
      && 'description' in rule
      && typeof rule.description === 'string'
      && 'category' in rule
      && typeof rule.category === 'string'
    );
  } catch (error) {
    console.error('Failed to parse beach guidelines:', error);
    return [];
  }
}

function getEntranceFeeValues(beach: BeachRecord) {
  const legacyValues = beach.entrancefee?.split('|') || [];
  const adultFee = beach.entrance_fee_adults || legacyValues[0] || beach.entrancefee;
  const childFee = beach.entrance_fee_children || legacyValues[1];
  const formatFee = (value: string | null | undefined) =>
    value ? (value.startsWith('₱') ? value : `₱${value}`) : 'Contact resort';

  return {
    adults: formatFee(adultFee),
    children: formatFee(childFee),
  };
}

export default function BeachProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const resolvedParams = use(params);
  const slug = resolvedParams.slug;

  const [beach, setBeach] = useState<BeachRecord | null>(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [notFound, setNotFound] = useState(false);
  const [activeTab, setActiveTab] = useState<'general' | 'posts' | 'cottages' | 'facilities' | 'dos' | 'reviews'>('general');
  const [showTourModal, setShowTourModal] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<PhotoViewerItem | null>(null);
  const [showFullDescription, setShowFullDescription] = useState(false);

  // Review System State (Matches Feedback Page Architecture)
  const [beachReviews, setBeachReviews] = useState<any[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [userRating, setUserRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [reviewCategory, setReviewCategory] = useState<'all' | 5 | 4 | 3 | 2 | 1>('all');

  const refreshBeachAndReviews = (initialLoad = false) => {
    if (initialLoad) setLoading(true);
    fetch(`/api/beaches/${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('Beach not found');
        return res.json();
      })
      .then((data) => {
        setBeach(data);
        setNotFound(false);
        setReviewCount(Number(data.review_count) || 0);
      })
      .catch(() => {
        setNotFound(true);
      })
      .finally(() => {
        if (initialLoad) setLoading(false);
      });

    fetch(`/api/beaches/${encodeURIComponent(slug)}/reviews`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setBeachReviews(data);
          setReviewCount(data.length);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshBeachAndReviews(true);

    fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((sessionData) => {
        setSignedIn(Boolean(sessionData?.user));
      })
      .catch(() => {});
  }, [slug]);

  useRealtimeSync(() => {
    refreshBeachAndReviews(false);
  });

  // 1st Image Requirement: Spinning indicator only (no text)
  if (loading) {
    if (!showSkeleton) {
      return <div className="min-h-[70vh] bg-[var(--color-bg)]" aria-hidden="true" />;
    }
    return (
      <div className="min-h-screen bg-[var(--color-bg)] pb-16" aria-busy="true" aria-label="Loading beach details">
        <div className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
          <div className="max-w-7xl mx-auto px-7 sm:px-8 lg:px-8 pt-6 pb-8 space-y-6">
            <div className="skeleton h-6 w-28" />
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2.5">
                <div className="skeleton h-9 w-72 max-w-full" />
                <div className="skeleton h-4 w-52" />
              </div>
              <div className="flex gap-3">
                <div className="skeleton h-11 w-36 !rounded-full" />
                <div className="skeleton h-11 w-36 !rounded-full" />
              </div>
            </div>
            <div className="skeleton h-64 sm:h-80 lg:h-96 w-full !rounded-2xl" />
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-7 sm:px-8 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="ui-card container-box space-y-3">
              <div className="skeleton h-6 w-40" />
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-4 w-5/6" />
              <div className="skeleton h-4 w-2/3" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[0, 1].map((idx) => (
                <div key={idx} className="ui-card overflow-hidden">
                  <div className="skeleton h-44 w-full !rounded-none" />
                  <div className="container-box space-y-2">
                    <div className="skeleton h-5 w-1/2" />
                    <div className="skeleton h-4 w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-6">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="ui-card container-box space-y-3">
                <div className="skeleton h-5 w-32" />
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !beach) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 bg-[var(--color-bg)] text-center px-4">
        <Compass className="w-12 h-12 text-[var(--color-title)] opacity-60" />
        <h2 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)]">Beach destination not found</h2>
        <p className="ui-card-body max-w-sm">
          We couldn&apos;t locate this beach listing. It may have been updated or moved.
        </p>
        <Link
          href="/map"
          className="btn-primary rounded-full gap-2"
        >
          <Navigation className="w-4 h-4" />
          <span>Explore Live Map</span>
        </Link>
      </div>
    );
  }

  const galleryImages = beach.images && beach.images.length > 0
    ? beach.images.map((img) => img.photo_url)
    : beach.cover_image
    ? [beach.cover_image]
    : [];

  const resortRules = parseResortRules(beach.rules);
  const resortPosts = beach.posts || [];

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      
      {/* ── 1. FULL-WIDTH HERO COVER ── */}
      <div className="relative w-full h-72 sm:h-84 md:h-96 rounded-none overflow-hidden bg-slate-950">
        {beach.cover_image || galleryImages[0] ? (
          <Image
            src={beach.cover_image || galleryImages[0]}
            alt={beach.name}
            fill
            priority
            quality={85}
            className="object-cover"
            style={{ objectPosition: beach.cover_image_position || '50% 50%' }}
            sizes="100vw"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#144679] text-white p-6">
            <Compass className="w-12 h-12 text-white/80 mb-2" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/30" />

        {/* Top Floating Control */}
        <div className="absolute top-4 left-3 right-3 sm:top-5 sm:left-6 sm:right-6 flex items-center justify-between z-20">
          <Link
            href="/map"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-black/40 backdrop-blur-sm px-3.5 py-2 text-white text-[length:var(--font-button)] font-medium transition-all hover:bg-black/55 group"
          >
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span>Back to Map</span>
          </Link>
        </div>

        {/* Clean Hero Bottom */}
        <div className="absolute bottom-5 left-4 right-4 sm:bottom-6 sm:left-8 sm:right-8 flex items-end justify-between gap-3 text-white z-20">
          <div className="min-w-0 space-y-1">
            <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-white drop-shadow-md break-words">
              {beach.name}
            </h1>
            <p className="text-[length:var(--font-card-body)] text-white/90 flex items-center gap-1.5 font-medium">
              <MapPin className="w-4 h-4 text-white flex-shrink-0" />
              <span className="break-words">{beach.location || 'Location not provided'}</span>
            </p>
          </div>

          {Number(beach.averagerating) > 0 && (
            <div className="shrink-0 bg-black/65 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full text-[length:var(--font-label)] font-semibold flex items-center gap-1.5 border border-white/20 shadow-md">
              <Star className="w-4 h-4 fill-[var(--color-gold)] text-[var(--color-gold)]" />
              <span>{Number(beach.averagerating).toFixed(1)}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── 2. CATEGORY TABS ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4">
        <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto pb-2 border-b border-[var(--color-border)] no-scrollbar">
          {[
            { id: 'general', label: 'General Info' },
            { id: 'posts', label: 'Posts' },
            { id: 'cottages', label: 'Cottage & Tables' },
            { id: 'facilities', label: 'Facilities' },
            { id: 'dos', label: "Do's & Don'ts" },
            { id: 'reviews', label: `Reviews (${reviewCount})` },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`shrink-0 lg:flex-1 inline-flex min-h-11 items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 text-[length:var(--font-btn)] whitespace-nowrap transition-all cursor-pointer relative ${
                  isActive
                    ? 'text-[var(--color-title)] font-semibold'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-title)] font-medium'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--field-focus)]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 3. MAIN CONTENT ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className={`grid grid-cols-1 w-full ${activeTab === 'general' ? 'lg:grid-cols-3 gap-6 lg:gap-8' : 'lg:grid-cols-1'}`}>
          
          {/* RIGHT COLUMN: Sidebar */}
          {activeTab === 'general' && (
          <div className="space-y-4 sm:space-y-6 order-1 lg:order-2 min-w-0">
            {/* Operating Schedule */}
            <div className="ui-card p-4 sm:p-5 space-y-3">
              <h3 className="ui-card-title">Operating Hours</h3>
              <div className="space-y-2">
                {formatOpeningHoursGroups(beach.openinghours).map((group) => (
                  <div key={`${group.days}-${group.hours}`} className="flex flex-wrap justify-between items-center gap-x-4 gap-y-1 ui-card-body">
                    <span>{group.days}</span>
                    <span className="font-semibold text-[var(--color-title)]">{group.hours}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Entrance Fees */}
            <div className="ui-card p-4 sm:p-5 space-y-3">
              <h3 className="ui-card-title">Entrance Fees</h3>
              <div className="space-y-2">
                {Object.entries(getEntranceFeeValues(beach)).map(([label, amount]) => (
                  <div key={label} className="flex flex-wrap justify-between items-center gap-x-4 gap-y-1 ui-card-body">
                    <span>
                      {label === 'adults' ? 'Adult' : 'Children / Senior'}
                    </span>
                    <span className="font-semibold text-[var(--color-title)]">{amount}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Contact & Social */}
            <div className="ui-card p-4 sm:p-5 space-y-3 sm:space-y-4">
              <h3 className="ui-card-title">Contact &amp; Social</h3>
              
              {beach.contactphone && (
                <div className="flex items-center gap-2 min-w-0">
                  <Phone className="w-4 h-4 text-[var(--color-title)] shrink-0" />
                  <a
                    href={`tel:${beach.contactphone}`}
                    className="ui-card-body text-[var(--color-title)] hover:underline font-medium break-all"
                  >
                    {beach.contactphone}
                  </a>
                </div>
              )}

              {beach.contactemail && (
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-4 h-4 text-[var(--color-title)] shrink-0" />
                  <a
                    href={`mailto:${beach.contactemail}`}
                    className="ui-card-body text-[var(--color-title)] hover:underline font-medium break-all"
                  >
                    {beach.contactemail}
                  </a>
                </div>
              )}

              {beach.facebookurl && (
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 fill-[var(--color-title)]" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                  <a
                    href={beach.facebookurl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ui-card-body text-[var(--color-title)] hover:underline font-medium inline-flex items-center gap-1"
                  >
                    Visit Facebook Page
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {beach.instagramurl && (
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 fill-pink-600" viewBox="0 0 24 24">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                  </svg>
                  <a
                    href={beach.instagramurl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ui-card-body text-[var(--color-title)] hover:underline font-medium inline-flex items-center gap-1"
                  >
                    Visit Instagram
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>

            {/* Plan Your Visit - Desktop Only */}
            <div className="hidden lg:block ui-card p-5 space-y-3">
              <h3 className="ui-card-title">Plan Your Visit</h3>
              <div className="space-y-3">
                <Link
                  href={`/map?beach=${encodeURIComponent(beach.slug)}&route=true`}
                  className="btn-primary w-full rounded-full gap-2"
                >
                  <Route className="w-4 h-4" />
                  <span>Get Directions</span>
                </Link>

                <Link
                  href="/weather"
                  className="btn-secondary w-full rounded-full gap-2"
                >
                  <Sun className="w-4 h-4" />
                  <span>View Weather</span>
                </Link>
              </div>
            </div>
          </div>
          )}

          {/* LEFT COLUMN: Main Content */}
          <div className={`w-full min-w-0 space-y-8 order-2 ${activeTab === 'general' ? 'lg:col-span-2' : 'lg:col-span-1'}`}>
          
          {/* ── TAB 1: GENERAL INFO ── */}
          {activeTab === 'general' && (
            <div className="space-y-8">
              {/* About Section */}
              <div className="space-y-3">
                <h2 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)]">
                  About {beach.name}
                </h2>
                <div className="text-[length:var(--font-body)] leading-[1.6] text-[var(--color-text)] text-justify">
                  {(() => {
                    const description = beach.description || 'No beach description provided yet.';
                    if (description.length <= 150) {
                      return <p>{description}</p>;
                    }
                    if (showFullDescription) {
                      return (
                        <>
                          <p>{description}</p>
                          <button
                            onClick={() => setShowFullDescription(false)}
                            className="text-[var(--color-title)] font-semibold hover:underline cursor-pointer"
                          >
                            See less
                          </button>
                        </>
                      );
                    }
                    const sentences = description
                      .split(/(?<=[.!?])\s+/)
                      .filter(s => s.trim().length > 0);
                    const preview = sentences.slice(0, 2).join(' ');
                    return (
                      <>
                        <p>{preview}. </p>
                        <button
                          onClick={() => setShowFullDescription(true)}
                          className="text-[var(--color-title)] font-semibold hover:underline cursor-pointer"
                        >
                          See more
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* 360 Virtual Tour */}
              <div className="space-y-3">
                <h2 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)]">
                  360° Virtual Tour
                </h2>
                {beach.virtualtoururl ? (
                  <div className="relative w-full h-80 sm:h-96 md:h-[460px] rounded-2xl overflow-hidden bg-black border border-[var(--color-border)] shadow-md">
                    <iframe
                      src={beach.virtualtoururl}
                      title={`${beach.name} 360 Tour`}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; magnetometer; picture-in-picture; web-share; vr; xr-spatial-tracking"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div className="ui-card p-8 text-center space-y-2">
                    <Compass className="w-8 h-8 mx-auto text-[var(--color-title)] opacity-70" />
                    <p className="ui-card-title">
                      No virtual tour available yet
                    </p>
                    <p className="ui-card-body max-w-sm mx-auto">
                      A virtual tour will appear here when the resort adds one.
                    </p>
                  </div>
                )}
              </div>

              {/* Quick Facts */}
              <div className="space-y-3">
                <h2 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)]">
                  Quick Facts
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                  <div className="ui-card p-3.5 sm:p-4 min-w-0">
                    <p className="ui-label uppercase text-[var(--color-text-secondary)]">Shoreline</p>
                    <p className="ui-card-title text-[length:var(--font-card-body)] mt-1 break-words">Sandy &amp; Pebble</p>
                  </div>
                  <div className="ui-card p-3.5 sm:p-4 min-w-0">
                    <p className="ui-label uppercase text-[var(--color-text-secondary)]">Best For</p>
                    <p className="ui-card-title text-[length:var(--font-card-body)] mt-1 break-words">Swim &amp; Sunset</p>
                  </div>
                  <div className="ui-card p-3.5 sm:p-4 min-w-0">
                    <p className="ui-label uppercase text-[var(--color-text-secondary)]">Parking</p>
                    <p className="ui-card-title text-[length:var(--font-card-body)] mt-1 break-words">On-site Area</p>
                  </div>
                  <div className="ui-card p-3.5 sm:p-4 min-w-0">
                    <p className="ui-label uppercase text-[var(--color-text-secondary)]">Vibe</p>
                    <p className="ui-card-title text-[length:var(--font-card-body)] mt-1 break-words">Family Friendly</p>
                  </div>
                </div>
              </div>

              {/* Plan Your Visit - Mobile Only */}
              <div className="lg:hidden space-y-3 pt-4 border-t border-[var(--color-border)]">
                <h3 className="ui-card-title">Plan Your Visit</h3>
                <div className="space-y-3">
                  <Link
                    href={`/map?beach=${encodeURIComponent(beach.slug)}&route=true`}
                    className="btn-primary w-full rounded-full gap-2"
                  >
                    <Route className="w-4 h-4" />
                    <span>Get Directions</span>
                  </Link>

                  <Link
                    href="/weather"
                    className="btn-secondary w-full rounded-full gap-2"
                  >
                    <Sun className="w-4 h-4" />
                    <span>View Weather</span>
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB 2: POSTS ── */}
            {activeTab === 'posts' && (
              <div className="space-y-6">
                <div className="space-y-5">
                  {resortPosts.length > 0 ? resortPosts.map((post, index) => (
                    <div
                      key={post.id || `${post.imageurl}-${index}`}
                      className="ui-surface overflow-hidden space-y-3"
                    >
                      <div className="p-4 flex items-center gap-3 border-b border-[var(--color-border)]">
                        <div className="w-9 h-9 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)] flex items-center justify-center font-semibold text-[length:var(--font-label)]">
                          {beach.name.charAt(0)}
                        </div>
                        <div>
                          <h4 className="ui-card-title text-[length:var(--font-card-body)]">{beach.name}</h4>
                          {post.createdat && (
                            <span className="ui-feedback text-[var(--color-text-secondary)]">
                              {new Date(post.createdat).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>

                      {post.caption && (
                        <div className="px-4 pb-4 ui-card-body text-[var(--color-text)]">
                          {post.caption}
                        </div>
                      )}

                      {post.imageurl && (
                        <div className="relative w-full h-72 sm:h-96 bg-black">
                          <Image src={post.imageurl} alt="Resort update" fill quality={85} className="object-cover" sizes="(max-width: 767px) 100vw, 800px" />
                        </div>
                      )}
                    </div>
                  )) : (
                    <p className="text-center ui-card-body py-8 w-full">
                      No resort updates have been posted yet.
                    </p>
                  )}
                </div>

              </div>
            )}

            {/* ── TAB 3: COTTAGE ── */}
            {activeTab === 'cottages' && (
              <div className="space-y-6">
                {beach.cottagefee && (
                  <div className="ui-card p-4 sm:p-5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <span className="ui-label uppercase tracking-wider text-[var(--color-text-secondary)]">Base Cottage Daily Rate</span>
                      <div className="text-[length:var(--font-h3)] font-bold text-[var(--color-title)] mt-1">
                        {beach.cottagefee.startsWith('₱') ? beach.cottagefee : `₱${beach.cottagefee}`}
                      </div>
                    </div>
                    <Ticket className="w-9 h-9 sm:w-10 sm:h-10 text-[var(--color-title)] opacity-60 shrink-0" />
                  </div>
                )}

                {beach.cottages && beach.cottages.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 w-full">
                    {beach.cottages.map((cottage) => (
                      <CottageCard
                        key={cottage.id}
                        name={cottage.name}
                        imageUrl={cottage.imageurl}
                        photoCount={cottage.photos?.length || 0}
                        price={cottage.price}
                        priceSuffix="/day"
                        capacity={cottage.capacity}
                        description={cottage.description}
                        onView={() => setSelectedDetail({
                          name: cottage.name,
                          description: cottage.description,
                          price: cottage.price,
                          priceUnit: 'day',
                          priceLabel: 'Rate',
                          capacity: cottage.capacity,
                          photos: cottage.photos?.length
                            ? cottage.photos.map((p) => ({
                                id: p.id,
                                imageurl: p.imageurl,
                                sortorder: p.sortorder,
                              }))
                            : cottage.imageurl
                              ? [{ imageurl: cottage.imageurl }]
                              : [],
                        })}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-center ui-card-body py-8">
                    No cottage details available yet.
                  </p>
                )}
              </div>
            )}

            {/* ── TAB 4: FACILITIES ── */}
            {activeTab === 'facilities' && (
              <div className="space-y-6">
                {beach.facility_items && beach.facility_items.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 w-full">
                    {beach.facility_items.map((facility) => (
                      <FacilityCard
                        key={facility.id}
                        name={facility.name}
                        category={facility.category}
                        imageUrl={facility.imageurl}
                        description={facility.description}
                        basePrice={facility.price}
                        rates={facility.rates}
                        onView={() => setSelectedDetail({
                          name: facility.name,
                          infoLabel: getFacilityCategoryLabel(facility.category),
                          description: facility.description,
                          price: facility.price,
                          feeItems: getFacilityFeeItems(facility.rates?.length ? facility.rates : facility.price),
                          photos: facility.photos?.length
                            ? facility.photos.map((p) => ({
                                imageurl: p.imageurl,
                                sortorder: p.sortorder,
                              }))
                            : facility.imageurl
                              ? [{ imageurl: facility.imageurl }]
                              : [],
                        })}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-center ui-card-body py-8">
                    No facility details available yet.
                  </p>
                )}
              </div>
            )}

            {/* ── TAB 5: DO'S & DON'TS ── */}
            {activeTab === 'dos' && (
              <div className="space-y-6">
                {resortRules.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-3">
                      <h3 className="ui-card-title text-[var(--color-success)]">
                        Do&apos;s
                      </h3>
                      {resortRules.filter((rule) => rule.type === 'do').map((rule, index) => (
                        <div key={rule.id} className="space-y-1 border-t border-[var(--color-border)] pt-2.5">
                          <h4 className="ui-card-title text-[length:var(--font-card-body)]">
                            <span className="mr-2">{index + 1}.</span>{rule.title}
                          </h4>
                          <p className="ui-card-body">{rule.description}</p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-3">
                      <h3 className="ui-card-title text-[var(--color-danger)]">
                        Don&apos;ts
                      </h3>
                      {resortRules.filter((rule) => rule.type === 'dont').map((rule, index) => (
                        <div key={rule.id} className="space-y-1 border-t border-[var(--color-border)] pt-2.5">
                          <h4 className="ui-card-title text-[length:var(--font-card-body)]">
                            <span className="mr-2">{index + 1}.</span>{rule.title}
                          </h4>
                          <p className="ui-card-body">{rule.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-center ui-card-body py-8">
                    No guidelines available yet.
                  </p>
                )}
              </div>
            )}

            {/* ── TAB 6: REVIEWS ── */}
            {activeTab === 'reviews' && (
              <div className="w-full space-y-6">
                <div className="ui-card p-4 sm:p-6 w-full space-y-4">
                  <h3 className="ui-card-title">Leave a Review</h3>
                  {!signedIn ? (
                    <div className="text-center py-4">
                      <p className="ui-card-body mb-3">
                        Sign in to share your experience
                      </p>
                      <Link
                        href={`/login?redirect=/beaches/${encodeURIComponent(beach.slug)}`}
                        className="btn-primary rounded-full"
                      >
                        Sign In
                      </Link>
                    </div>
                  ) : (
                    <form onSubmit={async (e) => {
                      e.preventDefault();
                      if (!signedIn) {
                        showToast('Please sign in to submit a review', 'error');
                        return;
                      }
                      setSubmittingReview(true);
                      try {
                        const res = await fetch(`/api/beaches/${encodeURIComponent(beach.slug)}/reviews`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            rating: userRating,
                            comment: reviewComment,
                          }),
                        });
                        if (res.ok) {
                          showToast('Review submitted successfully', 'success');
                          setReviewComment('');
                          setUserRating(5);
                          refreshBeachAndReviews(false);
                        } else {
                          showToast('Failed to submit review', 'error');
                        }
                      } catch {
                        showToast('Failed to submit review', 'error');
                      } finally {
                        setSubmittingReview(false);
                      }
                    }} className="w-full space-y-4">
                      <div>
                        <label className="ui-label uppercase tracking-wider mb-2">Overall Rating</label>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((value) => (
                            <button
                              key={value}
                              type="button"
                              onClick={() => setUserRating(value)}
                              onMouseEnter={() => setHoverRating(value)}
                              onMouseLeave={() => setHoverRating(null)}
                              aria-label={`Rate ${value} out of 5 stars`}
                              className="flex min-h-11 min-w-11 items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                            >
                              <Star
                                className={`w-6 h-6 ${
                                  (hoverRating !== null ? hoverRating : userRating) >= value
                                    ? 'fill-[var(--color-gold)] text-[var(--color-gold)]'
                                    : 'text-[var(--color-border)]'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="ui-label uppercase tracking-wider mb-2">Your Experience</label>
                        <textarea
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Share what you loved about this beach..."
                          className="ui-field resize-none"
                          rows={3}
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="btn-primary w-full rounded-full"
                      >
                        {submittingReview ? 'Submitting...' : 'Submit Review'}
                      </button>
                    </form>
                  )}
                </div>

                {/* Rating Filter Categories */}
                <div className="flex items-center gap-2 overflow-x-auto pb-2 w-full">
                  <button
                    type="button"
                    onClick={() => setReviewCategory('all')}
                    className={`min-h-10 px-4 py-2 rounded-full text-[length:var(--font-button)] font-semibold whitespace-nowrap border transition cursor-pointer ${
                      reviewCategory === 'all'
                        ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)]'
                        : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:border-[var(--field-focus)]'
                    }`}
                  >
                    All ({beachReviews.length})
                  </button>
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <button
                      type="button"
                      key={rating}
                      onClick={() => setReviewCategory(rating as any)}
                      className={`min-h-10 px-4 py-2 rounded-full text-[length:var(--font-button)] font-semibold whitespace-nowrap border transition cursor-pointer ${
                        reviewCategory === rating
                          ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)]'
                          : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:border-[var(--field-focus)]'
                      }`}
                    >
                      {rating}★ ({beachReviews.filter((r) => r.rating === rating).length})
                    </button>
                  ))}
                </div>

                {/* Reviews List */}
                {reviewsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-[var(--color-title)] border-t-transparent" />
                  </div>
                ) : (
                  <div className="w-full space-y-4">
                    {(() => {
                      const filtered = reviewCategory === 'all'
                        ? beachReviews
                        : beachReviews.filter((r) => r.rating === reviewCategory);
                      return filtered.length > 0 ? (
                        filtered.map((rev) => (
                          <TestimonialCard
                            key={rev.id}
                            authorName={maskReviewerName(rev.reviewer_name || 'Anonymous')}
                            badgeLabel="Visitor"
                            rating={rev.rating}
                            comment={rev.comment}
                            dateLabel={
                              rev.createdat
                                ? new Date(rev.createdat).toLocaleDateString(undefined, {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                  })
                                : undefined
                            }
                            dateTime={rev.createdat}
                            className="w-full"
                          />
                        ))
                      ) : (
                        <p className="text-center ui-card-body py-8">
                          No reviews yet for this category.
                        </p>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Fullscreen Virtual Tour Viewer Modal ── */}
      <VirtualTourModal
        isOpen={showTourModal}
        onClose={() => setShowTourModal(false)}
        tourUrl={beach.virtualtoururl}
        beachName={beach.name}
      />
      {selectedDetail && (
        <PhotoViewerModal
          item={selectedDetail}
          onClose={() => setSelectedDetail(null)}
        />
      )}
    </div>
  );
}
