'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { X, ExternalLink, ArrowRight, Star, ChevronDown } from 'lucide-react';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { useRealtimeSync } from '@/lib/realtime-sync';
import type { BeachRecord } from '@/lib/db/beaches';
import type { WeatherData } from '@/lib/services/weather';
import type { TideExtreme } from '@/lib/services/tideinterpolation';
import { WeatherIcon } from '@/components/weathericon';
import TideCard from '@/components/tidecard';

const LandingMapPreview = dynamic(
  () => import('@/components/map/map').then((mod) => mod.MapView),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-sky-50 dark:bg-neutral-900 text-xs text-slate-400">
        Loading map preview...
      </div>
    ),
  }
);

const PREVIEW_AI_CONVERSATIONS = [
  {
    chip: 'Nearest beach?',
    q: 'Asa ang pinakaduol nga beach sa Binongkalan?',
    a: 'Duol ra kaayo ang Rañola Beach ug LiteBay Resort gikan sa highway! Pwede ka maka-check sa pins sa mapa para sa saktong entrance.',
  },
  {
    chip: 'Entrance fees?',
    q: 'Pila ang entrance fees ug cottages?',
    a: 'Barato ra! Kasagaran ₱20–₱50 ang entrance ug ₱300–₱2,500 ang cottages depende sa resort ug gidak-on.',
  },
  {
    chip: 'Best time to swim?',
    q: 'Unsay nindot nga oras maligo karon?',
    a: 'Nindot maligo kon High Tide (Taob) o sayo sa buntag (7–10 AM) kay tin-aw ang tubig ug dili pa init kaayo.',
  },
];

/* ================================================================
   BEACH DATA WITH AUTHENTIC "ABOUT" CONTENT
   ================================================================ */
interface VirtualTourItem {
  id: string;
  name: string;
  tagline: string;
  shortDescription: string;
  fullDescription: string;
  coverImage: string;
  heroImage: string;
  tourUrl: string;
  slug: string;
  details: {
    duration: string;
    bestVisit: string;
    terrain: string;
    distance: string;
  };
}

const BEACHES: VirtualTourItem[] = [
  {
    id: 'ranola',
    name: 'Rañola Beach',
    tagline: 'Experience Comfort & Serenity',
    shortDescription: 'Tranquil shoreline with authentic open cottages and crystal shallows in Binongkalan.',
    fullDescription: 'Tranquil shoreline with authentic open cottages and crystal clear shallows in Binongkalan. Famous for its flat pebble beach and gradual water depth that makes it the safest swimming destination for families, children, and senior citizens with convenient roadside access.',
    coverImage: '/panoee-ranola.webp',
    heroImage: '/ranola.jpg',
    tourUrl: 'https://tour.panoee.net/iframe/6ac49842bbd7eb16f94a9d31?embedFullscreen=1&embedVr=0&embedGyro=1',
    slug: 'ranola',
    details: {
      duration: 'Full day visit',
      bestVisit: 'Nov–May',
      terrain: 'White Pebble & Sand',
      distance: '8.4 km from town',
    },
  },
  {
    id: 'litebay',
    name: 'LiteBay Resort',
    tagline: 'Your Comfortable Coastal Retreat',
    shortDescription: 'Peaceful private cove with shaded cottage huts and relaxing Camotes Sea breezes.',
    fullDescription: 'Peaceful private cove with shaded cottage huts and relaxing Camotes Sea breezes. Perched along the coastal cliffs with day-use cottage huts, refreshing sea horizon vistas, table rentals, and kayak adventures overlooking the Camotes Sea.',
    coverImage: '/panoee-litebay.webp',
    heroImage: '/litebay.jpg',
    tourUrl: 'https://tour.panoee.net/iframe/6ac4b494035368b0747a8077?embedFullscreen=1&embedVr=0&embedGyro=1',
    slug: 'litebay',
    details: {
      duration: 'Half or full day',
      bestVisit: 'Year-round',
      terrain: 'Sandy Cove',
      distance: '9.1 km from town',
    },
  },
  {
    id: 'majestique',
    name: 'Majestique View Resort',
    tagline: 'Indulge in Tranquility & Sea Views',
    shortDescription: 'Cliffside vistas overlooking the open Camotes Sea with coral reef shallows.',
    fullDescription: 'Cliffside vistas overlooking the open Camotes Sea with coral reef shallows. Features an elevated ocean deck, tranquil relaxation cottages, and breathtaking sunset panoramas directly above Binongkalan\'s pristine coral reef waters.',
    coverImage: '/panoee-majestique.webp',
    heroImage: '/majestique.jpg',
    tourUrl: 'https://tour.panoee.net/iframe/6ac4ba6cbbd7eb16f94d41cc?embedFullscreen=1&embedVr=0&embedGyro=1',
    slug: 'majestiqueview',
    details: {
      duration: 'Half or full day',
      bestVisit: 'Nov–May',
      terrain: 'Coral Reef Shallows',
      distance: '10.2 km from town',
    },
  },
  {
    id: 'hinagdan',
    name: 'Hinagdan Beach',
    tagline: 'Natural Rock Steps & Crystal Waters',
    shortDescription: 'Iconic limestone staircase descending directly into refreshing natural tidal pools.',
    fullDescription: 'Iconic limestone staircase descending directly into refreshing natural tidal pools. Known throughout Catmon for its dramatic cliffside rock formations, refreshing natural salt tidal pools, and thrilling cliff-jumping experience right on the edge of the sea.',
    coverImage: '/panoee-hinagdan.webp',
    heroImage: '/hinagdan.jpg',
    tourUrl: 'https://tour.panoee.net/6ac4ba7dbbd7eb16f94d4334',
    slug: 'hinagdan',
    details: {
      duration: 'Half day trip',
      bestVisit: 'Dec–Apr',
      terrain: 'Limestone Steps',
      distance: '11 km from town',
    },
  },
];

/* ================================================================
   SYSTEM TESTIMONIAL INTERFACE & HELPERS
   ================================================================ */
interface SystemTestimonial {
  id: string;
  user_name: string;
  profileimageurl?: string | null;
  user_role?: string;
  rating: number;
  comment: string;
  createdat: string;
}

function maskUserName(name: string): string {
  if (!name || name.trim() === '' || name.toLowerCase().includes('dagat ta bai user')) {
    return 'Community member';
  }
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    const p = parts[0];
    return p.length > 1 ? `${p[0]}***` : `${p}***`;
  }
  const first = parts[0];
  const last = parts[parts.length - 1];
  return `${first[0]}*** ${last[0]}***`;
}

function formatRole(role: string | undefined): string {
  const labels: Record<string, string> = {
    user: 'Visitor',
    beach_owner: 'Beach owner',
    beach_manager: 'Beach manager',
    admin: 'Administrator',
  };
  return role ? labels[role] || 'Visitor' : 'Visitor';
}

/* ================================================================
   HOME PAGE — Editorial Magazine Layout
   ================================================================ */
export default function HomePage() {
  const router = useRouter();
  const [selectedTour, setSelectedTour] = useState<VirtualTourItem | null>(null);
  const [activeBeachSlugs, setActiveBeachSlugs] = useState<Set<string> | null>(null);
  const [beachesList, setBeachesList] = useState<BeachRecord[]>([]);
  const [previewSelectedBeach, setPreviewSelectedBeach] = useState<BeachRecord | null>(null);
  const [liveWeather, setLiveWeather] = useState<WeatherData | null>(null);
  const [liveTides, setLiveTides] = useState<TideExtreme[]>([]);
  const [activeAiPrompt, setActiveAiPrompt] = useState<number>(0);

  const fetchLiveWeatherAndTides = async () => {
    try {
      const [wRes, tRes] = await Promise.all([
        fetch('/api/weather', { cache: 'no-store' }),
        fetch('/api/tides', { cache: 'no-store' }),
      ]);
      if (wRes.ok) {
        const wData = await wRes.json();
        if (wData) setLiveWeather(wData);
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        if (Array.isArray(tData?.extremes)) setLiveTides(tData.extremes);
      }
    } catch {
      // Safe fallback
    }
  };

  const fetchActiveBeaches = async () => {
    try {
      const res = await fetch('/api/beaches', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setBeachesList(data);
          const slugs = new Set<string>();
          for (const b of data) {
            if (b?.slug) slugs.add(String(b.slug).toLowerCase());
            if (b?.name) slugs.add(String(b.name).toLowerCase());
          }
          setActiveBeachSlugs(slugs);
        }
      }
    } catch {
      // Ignore error and keep default list
    }
  };
  const [loadVirtualTour, setLoadVirtualTour] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [systemTestimonials, setSystemTestimonials] = useState<SystemTestimonial[]>([]);
  const [expandedAbout, setExpandedAbout] = useState<Record<string, boolean>>({});

  const toggleAbout = (id: string) => {
    setExpandedAbout((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  /* Redirect authenticated users */
  useEffect(() => {
    fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          setIsAuthenticated(true);
          router.replace('/home');
        }
      })
      .catch(() => {});
  }, [router]);

  /* Fetch system testimonials */
  const fetchSystemTestimonials = async () => {
    try {
      const res = await fetch('/api/platform-feedback');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          const highRated = data.filter(
            (item: SystemTestimonial) => item.rating >= 4 && item.rating <= 5
          );
          setSystemTestimonials(highRated);
        }
      }
    } catch {
      setSystemTestimonials([]);
    }
  };

  useEffect(() => {
    void fetchSystemTestimonials();
    void fetchActiveBeaches();
    void fetchLiveWeatherAndTides();
  }, []);

  useRealtimeSync(() => {
    void fetchSystemTestimonials();
    void fetchActiveBeaches();
  });

  /* Gyroscope forwarding to tour iframe */
  const visibleBeaches = activeBeachSlugs
    ? BEACHES.filter(
        (beach) =>
          activeBeachSlugs.has(beach.slug.toLowerCase()) ||
          activeBeachSlugs.has(beach.id.toLowerCase()) ||
          activeBeachSlugs.has(beach.name.toLowerCase())
      )
    : BEACHES;

  /* Scroll to top on mount */
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);
  useEffect(() => {
    if (!loadVirtualTour) return;

    const panoIframeName = 'tour-embeded';
    let rafId: number | null = null;
    let lastPostTime = 0;

    const handleDeviceMotion = (e: DeviceMotionEvent) => {
      const now = performance.now();
      if (now - lastPostTime < 66) return;
      if (rafId !== null) return;

      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        lastPostTime = performance.now();
        const iframe = document.getElementById(panoIframeName) as HTMLIFrameElement | null;
        if (iframe && iframe.contentWindow) {
          iframe.contentWindow.postMessage(
            {
              type: 'devicemotion',
              deviceMotionEvent: {
                acceleration: {
                  x: e.acceleration?.x ?? null,
                  y: e.acceleration?.y ?? null,
                  z: e.acceleration?.z ?? null,
                },
                accelerationIncludingGravity: {
                  x: e.accelerationIncludingGravity?.x ?? null,
                  y: e.accelerationIncludingGravity?.y ?? null,
                  z: e.accelerationIncludingGravity?.z ?? null,
                },
                rotationRate: {
                  alpha: e.rotationRate?.alpha ?? null,
                  beta: e.rotationRate?.beta ?? null,
                  gamma: e.rotationRate?.gamma ?? null,
                },
                interval: e.interval,
                timeStamp: e.timeStamp,
              },
            },
            '*'
          );
        }
      });
    };

    window.addEventListener('devicemotion', handleDeviceMotion, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('devicemotion', handleDeviceMotion);
    };
  }, [loadVirtualTour]);

  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-black text-slate-900 dark:text-white font-display overflow-x-hidden transition-colors duration-200">

      {/* ============================================================
          HERO SECTION — Full-bleed cinematic beach photo with overlay text
          ============================================================ */}
      <section className="editorial-hero relative w-full h-[85vh] sm:h-[90vh] lg:h-screen overflow-hidden">
        {/* Background Image */}
        <Image
          src="/landing.png"
          alt="Binongkalan Coastline"
          fill
          priority
          className="object-cover object-center"
          sizes="100vw"
        />
        {/* Dark gradient overlay for text readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/10 to-black/50" />
        {/* Additional Dark Overlay in Dark Mode */}
        <div className="absolute inset-0 hidden dark:block bg-black/45 pointer-events-none" />

        {/* Hero Text Content — Center Aligned */}
        <div className="absolute inset-0 flex flex-col justify-center items-center text-center px-6 sm:px-10 lg:px-20">
          <ScrollReveal direction="up" duration={900}>
            <h1
              className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-semibold uppercase leading-[1.1] tracking-normal max-w-4xl mx-auto animate-binongkalan-title select-none"
              style={{ fontFamily: 'var(--font-sig-caveat), cursive' }}
            >
              BINONGKALAN
            </h1>
          </ScrollReveal>
          <ScrollReveal direction="up" duration={800} delay={100}>
            <p
              className="text-lg sm:text-xl md:text-2xl text-white/90 drop-shadow-md select-none font-normal"
              style={{ fontFamily: 'var(--font-montserrat), sans-serif' }}
            >
              CATMON, PHILIPPINES
            </p>
          </ScrollReveal>
          <ScrollReveal direction="up" duration={800} delay={200}>
            <div className="mt-24 sm:mt-28 md:mt-32 flex flex-col items-center justify-center text-center gap-3.5 max-w-xl mx-auto">
              {/* Start Exploring Button */}
              <div>
                <Link
                  href={isAuthenticated ? '/map' : '/register?redirect=/map'}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-[#F4BF3E] hover:bg-[#e2af35] text-black font-display uppercase tracking-[0.12em] font-semibold text-xs sm:text-sm transition-all duration-200 shadow-lg shadow-amber-500/25 hover:shadow-amber-500/40 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer group"
                >
                  <span>Start Exploring</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </div>

              {/* Beach Owner Application Anchor Link */}
              <p className="font-display text-xs sm:text-sm text-white/95 flex items-center justify-center gap-1.5 flex-wrap drop-shadow-md">
                <span>Are you a beach or resort owner who wants to get featured?</span>
                <a
                  href="#apply-section"
                  className="inline-flex items-center gap-1 text-[#F4BF3E] hover:text-amber-300 font-bold underline underline-offset-4 transition-all hover:translate-x-0.5 cursor-pointer"
                >
                  <span>Apply here</span>
                  <span aria-hidden="true">&rarr;</span>
                </a>
              </p>
            </div>
          </ScrollReveal>
        </div>

        {/* Interactive & Animated Scroll indicator */}
        <a
          href="#choose-beach"
          aria-label="Scroll down to explore beaches"
          className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 text-white/80 hover:text-[#F4BF3E] transition-all duration-200 cursor-pointer group z-20"
        >
          <span className="text-[10px] uppercase tracking-[0.25em] font-display font-medium text-white/75 group-hover:text-[#F4BF3E] transition-colors">
            Scroll
          </span>
          <ChevronDown className="w-5 h-5 text-[#F4BF3E] animate-bounce" />
        </a>
      </section>

      {/* ============================================================
          SECTION TITLE — "Choose Your Beach" (Text only)
          ============================================================ */}
      <section id="choose-beach" className="w-full bg-white dark:bg-black pt-8 sm:pt-10 lg:pt-12 pb-4 sm:pb-6 px-6 sm:px-10 lg:px-20 text-center scroll-mt-6">
        <ScrollReveal direction="up" duration={700}>
          <span className="text-[11px] sm:text-xs font-display font-semibold tracking-[0.28em] text-[#F4BF3E] uppercase block mb-2">
            Explore Catmon Coastlines
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold uppercase tracking-tight text-slate-900 dark:text-white">
            Choose Your Beach
          </h2>
          <div className="w-12 h-0.5 bg-[#F4BF3E] mx-auto mt-4" />
        </ScrollReveal>
      </section>

      {/* ============================================================
          ALTERNATING BEACH SECTIONS — Editorial magazine layout
          Each beach gets a large photo with organic wavy clip-path edge,
          alternating left/right, with a large decorative number behind text
          ============================================================ */}
      {visibleBeaches.map((beach, index) => {
        const isEven = index % 2 === 0;
        const number = `${index + 1}.`;
        const isExpanded = Boolean(expandedAbout[beach.id]);

        return (
          <section
            key={beach.id}
            id={`beach-${beach.id}`}
            className="editorial-beach-section relative w-full overflow-hidden"
          >
            {/* DESKTOP LAYOUT (lg+) */}
            <div className="hidden lg:grid lg:grid-cols-2 min-h-[70vh] xl:min-h-[75vh]">
              {/* Image Side */}
              <div className={`relative ${isEven ? 'order-1' : 'order-2'}`}>
                <div className={`relative w-full h-full min-h-[500px] ${isEven ? 'editorial-clip-right' : 'editorial-clip-left'}`}>
                  <Image
                    src={beach.heroImage}
                    alt={beach.name}
                    fill
                    className="object-cover"
                    sizes="50vw"
                    loading="lazy"
                  />
                </div>
              </div>

              {/* Text Side */}
              <div className={`relative flex items-center ${isEven ? 'order-2 pl-8 xl:pl-16 pr-12 xl:pr-20' : 'order-1 pr-8 xl:pr-16 pl-12 xl:pl-20'} py-16`}>
                {/* Large Decorative Number */}
                <span className={`editorial-number absolute ${isEven ? 'right-8 xl:right-16' : 'left-8 xl:left-16'} top-1/2 -translate-y-1/2 text-[12rem] xl:text-[16rem] font-brand font-bold text-[#F4BF3E]/25 dark:text-neutral-700/70 select-none pointer-events-none leading-none`}>
                  {number}
                </span>

                <ScrollReveal direction={isEven ? 'left' : 'right'} duration={700}>
                  <div className="relative z-10 max-w-md">
                    <h3
                      className="text-2xl xl:text-3xl font-semibold text-slate-900 dark:text-white uppercase tracking-normal leading-tight"
                      style={{ fontFamily: 'var(--font-montserrat), sans-serif' }}
                    >
                      {beach.name}
                    </h3>

                    {/* Beach Details — About ONLY with See More */}
                    <div className="mt-5 text-sm text-slate-600 dark:text-slate-300">
                      <p className="leading-relaxed">
                        {isExpanded ? beach.fullDescription : beach.shortDescription}
                        <button
                          type="button"
                          onClick={() => toggleAbout(beach.id)}
                          className="ml-2 text-[#1F3F74] dark:text-[#F4BF3E] font-semibold underline text-xs cursor-pointer hover:opacity-80 transition-opacity inline-block"
                        >
                          {isExpanded ? 'See less' : 'See more'}
                        </button>
                      </p>
                    </div>

                    {/* CTA Links */}
                    <div className="mt-7 flex items-center gap-4">
                      <Link
                        href={isAuthenticated ? `/beaches/${beach.slug}` : `/register?redirect=/beaches/${beach.slug}`}
                        className="inline-flex items-center gap-2 text-sm font-display font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider hover:text-[#F4BF3E] dark:hover:text-amber-300 transition-colors group"
                      >
                        More Details
                        <span className="inline-block w-5 h-px bg-[#1F3F74] dark:bg-[#F4BF3E] group-hover:bg-[#F4BF3E] group-hover:w-8 transition-all duration-300" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTour(beach);
                          setLoadVirtualTour(true);
                        }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F4BF3E] hover:bg-[#e2af35] text-black text-xs font-display font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer"
                      >
                        Explore 360°
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </ScrollReveal>
              </div>
            </div>

            {/* MOBILE / TABLET LAYOUT (<lg) */}
            <div className="lg:hidden">
              {/* Full-width image */}
              <div className="relative w-full h-[45vh] sm:h-[50vh] editorial-clip-bottom">
                <Image
                  src={beach.heroImage}
                  alt={beach.name}
                  fill
                  className="object-cover"
                  sizes="100vw"
                  loading="lazy"
                />
              </div>

              {/* Text content below image */}
              <div className="relative px-6 sm:px-10 py-10 sm:py-14">
                {/* Decorative Number */}
                <span className="editorial-number absolute right-4 sm:right-8 top-0 -translate-y-1/3 text-[8rem] sm:text-[10rem] font-brand font-bold text-[#F4BF3E]/25 dark:text-neutral-700/70 select-none pointer-events-none leading-none">
                  {number}
                </span>

                <ScrollReveal direction="up" duration={650}>
                  <div className="relative z-10 max-w-lg">
                    <h3
                      className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white uppercase tracking-normal leading-tight"
                      style={{ fontFamily: 'var(--font-montserrat), sans-serif' }}
                    >
                      {beach.name}
                    </h3>

                    <div className="mt-4 text-sm text-slate-600 dark:text-slate-300">
                      <p className="leading-relaxed">
                        {isExpanded ? beach.fullDescription : beach.shortDescription}
                        <button
                          type="button"
                          onClick={() => toggleAbout(beach.id)}
                          className="ml-2 text-[#1F3F74] dark:text-[#F4BF3E] font-semibold underline text-xs cursor-pointer hover:opacity-80 transition-opacity inline-block"
                        >
                          {isExpanded ? 'See less' : 'See more'}
                        </button>
                      </p>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <Link
                        href={isAuthenticated ? `/beaches/${beach.slug}` : `/register?redirect=/beaches/${beach.slug}`}
                        className="inline-flex items-center gap-2 text-sm font-display font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider hover:text-[#F4BF3E] dark:hover:text-amber-300 transition-colors"
                      >
                        More Details
                        <span className="inline-block w-5 h-px bg-[#1F3F74] dark:bg-[#F4BF3E]" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTour(beach);
                          setLoadVirtualTour(true);
                        }}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#F4BF3E] hover:bg-[#e2af35] text-black text-xs font-display font-semibold uppercase tracking-wider transition-all duration-200 cursor-pointer"
                      >
                        Explore 360°
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </ScrollReveal>
              </div>
            </div>
          </section>
        );
      })}

      {/* ============================================================
          SECTION 3: WHAT TO EXPECT — Embedded Interactive (Non-Redirecting) Previews
          ============================================================ */}
      <section className="w-full bg-white dark:bg-black border-t border-slate-100 dark:border-neutral-900 transition-colors duration-200 py-16 sm:py-24 px-6 sm:px-10 lg:px-20 overflow-hidden">
        <div className="max-w-6xl mx-auto space-y-16 sm:space-y-24">
          <ScrollReveal direction="up" duration={700}>
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <span className="text-[11px] sm:text-xs font-display font-semibold tracking-[0.28em] text-[#F4BF3E] uppercase block">
                Next-Gen Coastal Guide
              </span>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold uppercase tracking-tight text-slate-900 dark:text-white">
                What to Expect on Dagat Ta Bai
              </h2>
              <div className="w-12 h-0.5 bg-[#F4BF3E] mx-auto mt-4" />
            </div>
          </ScrollReveal>

          {/* Row 1: Embedded Interactive Map Preview (Left) + Description & Gated CTA (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <ScrollReveal direction="left" duration={700} className="lg:col-span-6">
              <div className="relative w-full h-[300px] sm:h-[350px] overflow-hidden border border-slate-200 dark:border-neutral-800 shadow-lg">
                <LandingMapPreview
                  beaches={beachesList}
                  center={[10.6348, 124.0272]}
                  zoom={16}
                  selectedBeachId={previewSelectedBeach?.id || null}
                  onSelectBeach={(beach) => setPreviewSelectedBeach(beach)}
                />
                {previewSelectedBeach && (
                  <div className="absolute bottom-3 left-3 right-3 z-[400] flex items-center justify-between gap-2 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md px-4 py-2.5 border border-slate-200 dark:border-neutral-700 shadow-md">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1F3F74] dark:text-white truncate">
                        {previewSelectedBeach.name}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Preview mode — sign up to view full details &amp; routes
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewSelectedBeach(null)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 cursor-pointer"
                      aria-label="Close preview info"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" duration={700} className="lg:col-span-6 space-y-4">
              <span className="inline-block text-[11px] font-display font-semibold uppercase tracking-[0.24em] text-[#F4BF3E]">
                01 &bull; Shoreline Navigation
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                Interactive Coastal Map
              </h3>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Explore Binongkalan&apos;s coastline with GPS-mapped beach pins, cottage pricing, road entryways, and instant turn-by-turn directions.
              </p>
              <div className="pt-2">
                <Link
                  href={isAuthenticated ? '/map' : '/register?redirect=/map'}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-display font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider hover:text-[#F4BF3E] transition-colors group"
                >
                  <span>Explore Map</span>
                  <span className="inline-block w-5 h-px bg-[#1F3F74] dark:bg-[#F4BF3E] group-hover:bg-[#F4BF3E] group-hover:w-8 transition-all duration-300" />
                </Link>
              </div>
            </ScrollReveal>
          </div>

          {/* Row 2: Weather & Tide Interactive Preview (Right) + Description & Gated CTA (Left) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <ScrollReveal direction="left" duration={700} className="lg:col-span-6 order-2 lg:order-1 space-y-4">
              <span className="inline-block text-[11px] font-display font-semibold uppercase tracking-[0.24em] text-[#F4BF3E]">
                02 &bull; Live Marine Data
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                Tide &amp; Weather Forecast
              </h3>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Check real-time Catmon weather, wind speed, UV index, and high/low tide curves so you always know the best time to swim.
              </p>
              <div className="pt-2">
                <Link
                  href={isAuthenticated ? '/weather' : '/register?redirect=/weather'}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-display font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider hover:text-[#F4BF3E] transition-colors group"
                >
                  <span>Check Weather</span>
                  <span className="inline-block w-5 h-px bg-[#1F3F74] dark:bg-[#F4BF3E] group-hover:bg-[#F4BF3E] group-hover:w-8 transition-all duration-300" />
                </Link>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" duration={700} className="lg:col-span-6 order-1 lg:order-2">
              <div
                className="relative overflow-hidden text-white p-5 sm:p-6 shadow-lg space-y-4 border border-slate-200/30 dark:border-neutral-800"
                style={{
                  backgroundImage: 'linear-gradient(180deg, #1F3F74 0%, #24687A 100%)',
                }}
              >
                {/* Live Weather Header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <WeatherIcon
                      code={liveWeather?.weatherCode ?? 0}
                      alt={liveWeather?.conditionLabel || 'Current weather'}
                      className="w-12 h-12 shrink-0"
                    />
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-extrabold text-white leading-none">
                          {liveWeather ? `${Math.round(liveWeather.temperature)}°C` : '—'}
                        </span>
                        <span className="text-xs font-medium text-white/90">
                          {liveWeather?.conditionLabel || 'Loading...'}
                        </span>
                      </div>
                      <p className="text-[11px] text-white/80 mt-1">
                        Barangay Binongkalan, Catmon, Cebu
                      </p>
                    </div>
                  </div>

                  <div className="hidden sm:grid grid-cols-3 gap-3 text-center text-[11px] bg-white/10 px-3 py-2">
                    <div>
                      <span className="text-white/70 block text-[10px]">Wind</span>
                      <span className="font-bold">
                        {liveWeather ? `${Math.round(liveWeather.windSpeed)} km/h` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-white/70 block text-[10px]">Waves</span>
                      <span className="font-bold">
                        {liveWeather?.waveHeight !== null && liveWeather?.waveHeight !== undefined
                          ? `${liveWeather.waveHeight.toFixed(1)} m`
                          : 'Calm'}
                      </span>
                    </div>
                    <div>
                      <span className="text-white/70 block text-[10px]">UV</span>
                      <span className="font-bold">
                        {liveWeather?.uvIndex !== null && liveWeather?.uvIndex !== undefined
                          ? liveWeather.uvIndex.toFixed(1)
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Real Live TideCard */}
                <div className="[&_.glass-card]:rounded-none [&_.glass-card]:bg-white/95 dark:[&_.glass-card]:bg-neutral-900/95">
                  <TideCard extremes={liveTides} />
                </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Row 3: Embedded Interactive Bai AI Chat Preview (Left) + Description & Gated CTA (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <ScrollReveal direction="left" duration={700} className="lg:col-span-6">
              <div className="overflow-hidden bg-slate-50 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 shadow-lg">
                {/* Mini Bai Header with wavy curve */}
                <div className="relative bg-gradient-to-r from-[#1F3F74] to-[#285296] px-5 pt-4 pb-6 text-white">
                  <div className="flex items-center gap-2.5">
                    <Image src="/images/bai.png" alt="Bai" width={34} height={34} className="w-8 h-8 object-contain" />
                    <span className="font-display text-sm font-bold">Bai</span>
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  </div>
                  <svg viewBox="0 0 400 20" preserveAspectRatio="none" className="absolute bottom-0 left-0 right-0 h-3 w-full" aria-hidden="true">
                    <path d="M0,14 Q100,2 200,14 T400,12 L400,20 L0,20 Z" className="fill-slate-50 dark:fill-neutral-900" />
                  </svg>
                </div>

                {/* Interactive Q&A Preview (does NOT redirect) */}
                <div className="p-5 space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    {PREVIEW_AI_CONVERSATIONS.map((conv, idx) => (
                      <button
                        key={conv.chip}
                        type="button"
                        onClick={() => setActiveAiPrompt(idx)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                          activeAiPrompt === idx
                            ? 'bg-[#1F3F74] text-white dark:bg-[#F4BF3E] dark:text-black shadow-xs'
                            : 'bg-white dark:bg-neutral-800 text-slate-600 dark:text-slate-300 hover:bg-[#F4BF3E]/25'
                        }`}
                      >
                        {conv.chip}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#1F3F74] text-white px-3.5 py-2.5 leading-relaxed">
                        {PREVIEW_AI_CONVERSATIONS[activeAiPrompt].q}
                      </div>
                    </div>
                    <div className="flex items-end gap-2">
                      <Image src="/images/bai.png" alt="" width={32} height={32} className="w-8 h-8 shrink-0 object-contain" />
                      <div className="max-w-[84%] rounded-2xl rounded-bl-sm bg-white dark:bg-neutral-800 text-slate-800 dark:text-slate-100 px-3.5 py-2.5 shadow-xs leading-relaxed">
                        {PREVIEW_AI_CONVERSATIONS[activeAiPrompt].a}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" duration={700} className="lg:col-span-6 space-y-4">
              <span className="inline-block text-[11px] font-display font-semibold uppercase tracking-[0.24em] text-[#F4BF3E]">
                03 &bull; 24/7 Local Guide
              </span>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                Bai Coastal Assistant
              </h3>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Ask questions anytime in Bisaya or English for verified entrance rates, cottage info, travel tips, and beach recommendations.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isAuthenticated) {
                      window.dispatchEvent(new CustomEvent('open-bai-chat'));
                    } else {
                      router.push('/register?redirect=/home');
                    }
                  }}
                  className="inline-flex items-center gap-2 text-xs sm:text-sm font-display font-semibold text-[#1F3F74] dark:text-[#F4BF3E] uppercase tracking-wider hover:text-[#F4BF3E] transition-colors group cursor-pointer"
                >
                  <span>Ask Bai Now</span>
                  <span className="inline-block w-5 h-px bg-[#1F3F74] dark:bg-[#F4BF3E] group-hover:bg-[#F4BF3E] group-hover:w-8 transition-all duration-300" />
                </button>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ============================================================
          SECTION 4: WHAT PEOPLE ARE SAYING (Platform Feedback)
          ============================================================ */}
      <section className="w-full bg-white dark:bg-black border-t border-slate-100 dark:border-neutral-900 transition-colors duration-200 py-16 sm:py-20 lg:py-24 px-6 sm:px-10 lg:px-20">
        <div className="max-w-6xl mx-auto">
          <ScrollReveal direction="up" duration={700}>
            <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
              <span className="text-[11px] sm:text-xs font-display font-semibold tracking-[0.28em] text-[#F4BF3E] uppercase block mb-2">
                Visitor Experiences
              </span>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold uppercase tracking-tight text-slate-900 dark:text-white">
                What People Are Saying
              </h2>
              <div className="w-12 h-0.5 bg-[#F4BF3E] mx-auto mt-4" />
            </div>
          </ScrollReveal>

          {systemTestimonials.length > 0 ? (
            <div className="flex overflow-x-auto pb-4 pt-1 snap-x snap-mandatory gap-5 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
              {systemTestimonials.map((item, index) => (
                <div
                  key={item.id}
                  className="w-[82vw] max-w-[320px] flex-shrink-0 snap-center sm:w-auto sm:max-w-none sm:flex-shrink"
                >
                  <ScrollReveal direction="up" delay={index * 100} duration={600} className="h-full">
                    <div className="h-full min-h-[200px] p-6 sm:p-7 bg-white dark:bg-black border border-[#1F3F74]/25 dark:border-[#4987BA]/40 shadow-sm hover:shadow-lg flex flex-col justify-between gap-4 hover:border-[#1F3F74] dark:hover:border-[#4987BA] transition-all duration-200">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1F3F74]/10 dark:bg-neutral-800 text-xs font-bold text-[#1F3F74] dark:text-[#4987BA] border border-[#1F3F74]/30 dark:border-[#4987BA]/50">
                              <span>{item.user_name?.trim().charAt(0).toUpperCase() || 'U'}</span>
                              {item.profileimageurl && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.profileimageurl}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={(event) => {
                                    event.currentTarget.style.display = 'none';
                                  }}
                                  className="absolute inset-0 h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                                {maskUserName(item.user_name)}
                              </div>
                              <div className="text-[11px] text-slate-400 dark:text-neutral-500">
                                {formatRole(item.user_role)}
                              </div>
                            </div>
                          </div>

                          {/* Star Rating */}
                          <div className="flex items-center gap-0.5 text-amber-500 flex-shrink-0">
                            {[...Array(5)].map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3.5 h-3.5 ${
                                  i < Math.round(item.rating)
                                    ? 'fill-[#F4BF3E] text-[#F4BF3E]'
                                    : 'fill-slate-200 text-slate-300 dark:fill-neutral-800 dark:text-neutral-700'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <p className="break-words text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed [overflow-wrap:anywhere]">
                          &ldquo;{item.comment}&rdquo;
                        </p>
                      </div>

                      <time className="text-[11px] text-slate-400 dark:text-neutral-500" dateTime={item.createdat}>
                        {new Date(item.createdat).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                      </time>
                    </div>
                  </ScrollReveal>
                </div>
              ))}
            </div>
          ) : (
            <ScrollReveal direction="up" duration={600}>
              <div className="mx-auto max-w-md border border-[#1F3F74]/30 bg-white dark:bg-[#0c0c0c] dark:border-[#4987BA]/60 p-8 text-center space-y-2">
                <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white uppercase">
                  Community Feedback
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Share your experience with Dagat Ta Bai to help fellow travelers.
                </p>
                <Link
                  href={isAuthenticated ? '/feedback' : '/register?redirect=/feedback'}
                  className="mt-3 inline-flex text-xs font-semibold text-[#1F3F74] dark:text-[#F4BF3E] hover:underline uppercase tracking-wider"
                >
                  Leave a feedback →
                </Link>
              </div>
            </ScrollReveal>
          )}
        </div>
      </section>

      {/* ============================================================
          BEACH OWNER APPLICATION SECTION — Editorial Partnership Callout
          ============================================================ */}
      <section
        id="apply-section"
        className="relative w-full bg-[#122B48] dark:bg-black text-white py-24 sm:py-28 lg:py-32 px-6 sm:px-10 lg:px-20 overflow-hidden scroll-mt-12"
      >
        {/* Real Beach Background Image */}
        <Image
          src="/apply.jpg"
          alt="Beach Resort Background"
          fill
          className="object-cover object-center pointer-events-none"
          sizes="100vw"
        />
        {/* Distinct Rich Blue Overlay */}
        <div className="absolute inset-0 bg-[#143e6c]/85 pointer-events-none" />
        {/* Additional Dark/Black Overlay in Dark Mode */}
        <div className="absolute inset-0 hidden dark:block bg-black/65 pointer-events-none" />

        <div className="max-w-3xl mx-auto relative z-10 text-center space-y-6">
          <ScrollReveal direction="up" duration={700}>
            <span className="text-[11px] sm:text-xs font-display font-semibold tracking-[0.25em] text-[#F4BF3E] uppercase block">
              Partner with Dagat Ta Bai
            </span>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl lg:text-5xl font-bold uppercase tracking-tight leading-[1.1] text-white dark:text-white">
              Own a Beach or Resort in Binongkalan?
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-200 font-display leading-relaxed max-w-2xl mx-auto">
              Showcase your cottages, entrance fees, and immersive 360° virtual tours on our interactive mapping platform.
            </p>

            <div className="mt-8 flex items-center justify-center">
              <Link
                href={isAuthenticated ? '/apply' : '/register?redirect=/apply'}
                className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-[#F4BF3E] hover:bg-[#e2af35] text-black text-xs sm:text-sm font-display font-semibold uppercase tracking-wider transition-all duration-200 shadow-md hover:shadow-lg cursor-pointer group"
              >
                <span>Apply as Beach Owner</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ============================================================
          360° Interactive Viewer Modal
          ============================================================ */}
      {selectedTour && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[10002] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-5xl bg-slate-950 border border-white/20 shadow-2xl flex flex-col overflow-hidden max-h-[92vh]">
            {/* Modal Header */}
            <div className="p-4 bg-slate-900 border-b border-white/10 flex items-center justify-between gap-3 text-white">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F4BF3E] animate-pulse" />
                <h3 className="font-display font-bold text-base sm:text-lg">
                  {selectedTour.name} — 360° Virtual Tour
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={isAuthenticated ? `/beaches/${selectedTour.slug}` : `/register?redirect=/beaches/${selectedTour.slug}`}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4BF3E] hover:bg-[#e2af35] text-black text-xs font-medium transition-colors"
                >
                  <span>View Beach Profile</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedTour(null)}
                  className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close 360 Tour"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Iframe Content */}
            <div className="relative w-full h-[55vh] sm:h-[65vh] bg-black">
              <iframe
                title={selectedTour.name}
                src={selectedTour.tourUrl}
                width="100%"
                height="100%"
                tabIndex={-1}
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; magnetometer; picture-in-picture; web-share; xr-spatial-tracking"
                className="w-full h-full border-0 block"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
