'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  MapPin,
  CheckCircle,
  XCircle,
  Clock,
  ArrowRight,
  Search,
} from 'lucide-react';
import { useRealtimeSync } from '@/lib/realtime-sync';
import type { BeachRecord } from '@/lib/db/beaches';
import type { WeatherData } from '@/lib/services/weather';
import { HomeBeachPlanner } from '@/components/homebeachplanner';
import { WeatherIcon } from '@/components/weathericon';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

interface TideApiResponse {
  current?: {
    height?: number;
    trend?: 'rising' | 'falling';
    nextExtreme?: {
      type: 'high' | 'low';
      time: string;
      height: number;
    } | null;
  };
}

interface ApplicationStatus {
  status: 'pending' | 'approved' | 'rejected' | 'none';
  submittedAt?: string;
  applicationId?: string;
}

function formatFirstName(fullname?: string | null, email?: string | null): string {
  const raw = fullname?.trim();
  if (raw) {
    if (raw.includes(',')) {
      const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) {
        return parts[1].split(/\s+/)[0].replace(/[^a-zA-Z0-9'-]/g, '') || 'Bai';
      }
      return parts[0].replace(/[^a-zA-Z0-9'-]/g, '') || 'Bai';
    }
    return raw.split(/\s+/)[0].replace(/[^a-zA-Z0-9'-]/g, '') || 'Bai';
  }
  return email?.split('@')[0] || 'Bai';
}

function getWeatherBackdropClass(code: number | undefined): string {
  if (code === undefined || code === 0) {
    return 'from-[#1B6EC2] via-[#2B8AE2] to-[#53B0F5] dark:from-[#0C2948] dark:via-[#143D6B] dark:to-[#1B4F85]';
  }
  if (code >= 51) {
    return 'from-[#243B55] via-[#345473] to-[#4A6E8D] dark:from-[#0B1726] dark:via-[#14273C] dark:to-[#1D3650]';
  }
  return 'from-[#2B5D8E] via-[#4176A8] to-[#6398C4] dark:from-[#0E243B] dark:via-[#173654] dark:to-[#224B70]';
}

function getBisayaGreeting(name: string): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return `Maayong buntag, ${name}!`;
  if (hour >= 12 && hour < 13) return `Maayong udto, ${name}!`;
  if (hour >= 13 && hour < 18) return `Maayong hapon, ${name}!`;
  return `Maayong gabii, ${name}!`;
}

/* ── Realistic vector icons for Before You Hit the Beach ── */
function SunVectorIcon() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      <circle cx="18" cy="18" r="7.5" fill="#FBBF24" />
      <g stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round">
        <line x1="18" y1="3.5" x2="18" y2="7" />
        <line x1="18" y1="29" x2="18" y2="32.5" />
        <line x1="3.5" y1="18" x2="7" y2="18" />
        <line x1="29" y1="18" x2="32.5" y2="18" />
        <line x1="7.7" y1="7.7" x2="10.2" y2="10.2" />
        <line x1="25.8" y1="25.8" x2="28.3" y2="28.3" />
        <line x1="28.3" y1="7.7" x2="25.8" y2="10.2" />
        <line x1="10.2" y1="25.8" x2="7.7" y2="28.3" />
      </g>
    </svg>
  );
}

function UmbrellaRainVectorIcon() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      <path d="M18 6C10.5 6 5 11.2 4.5 18h27C31 11.2 25.5 6 18 6Z" fill="#0EA5E9" />
      <path d="M18 6c-3.5 0-6.5 5.2-6.8 12h13.6C24.5 11.2 21.5 6 18 6Z" fill="#38BDF8" />
      <path d="M18 18v9.5a3 3 0 0 1-6 0" stroke="#1E3A5F" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <line x1="18" y1="4" x2="18" y2="6" stroke="#1E3A5F" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="9" cy="24" r="1.4" fill="#38BDF8" />
      <circle cx="27" cy="25" r="1.4" fill="#38BDF8" />
    </svg>
  );
}

function PartlyCloudyVectorIcon() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      <circle cx="13" cy="14" r="5.5" fill="#FBBF24" />
      <path
        d="M12 26h14.5a4.5 4.5 0 0 0 .5-8.97A6.5 6.5 0 0 0 14.4 15.6 5.2 5.2 0 0 0 12 26Z"
        fill="#E2E8F0"
        stroke="#94A3B8"
        strokeWidth="1.2"
      />
    </svg>
  );
}

function LifeVestVectorIcon() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      <path
        d="M11 6h4l3 4 3-4h4l3 7v14a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V13l3-7Z"
        fill="#F97316"
      />
      <path d="M15 6h6l-3 5-3-5Z" fill="#0F172A" opacity="0.2" />
      <rect x="16.5" y="11" width="3" height="18" fill="#1E3A5F" />
      <rect x="8" y="19" width="20" height="3" rx="1" fill="#FBBF24" />
      <rect x="8" y="24" width="20" height="2.2" rx="1" fill="#1E3A5F" opacity="0.8" />
    </svg>
  );
}

function GarbageBagVectorIcon() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      <path
        d="M14 9l-2-3h12l-2 3c3.8 2.5 6 7 6 13.5 0 4.5-2.5 7.5-10 7.5S8 27 8 22.5C8 16 10.2 11.5 14 9Z"
        fill="#334155"
      />
      <path d="M13 10.5c3.2.8 6.8.8 10 0" stroke="#F4BF3E" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M13 17c-.5 3-.2 6 .8 8" stroke="#64748B" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function WaterBottleVectorIcon() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      <rect x="15" y="4" width="6" height="3.5" rx="1" fill="#1E3A5F" />
      <path
        d="M14 9.5h8l1.5 3.5V29a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 12.5 29V13L14 9.5Z"
        fill="#38BDF8"
      />
      <rect x="12.5" y="17" width="11" height="6" fill="#FFFFFF" opacity="0.7" />
    </svg>
  );
}

function SunscreenSunglassesVectorIcon() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
      {/* Sunscreen lotion bottle */}
      <rect x="7" y="10" width="11" height="20" rx="3" fill="#FBBF24" />
      <rect x="10" y="6" width="5" height="4" rx="1" fill="#F97316" />
      <circle cx="12.5" cy="19" r="3" fill="#FFFFFF" opacity="0.85" />
      {/* Sunglasses */}
      <rect x="17" y="20" width="7" height="5" rx="2" fill="#0F172A" />
      <rect x="26" y="20" width="7" height="5" rx="2" fill="#0F172A" />
      <line x1="24" y1="22" x2="26" y2="22" stroke="#0F172A" strokeWidth="1.8" />
    </svg>
  );
}

function buildSimpleCoastalReminders(weather: WeatherData | null, tides: TideApiResponse | null) {
  const todayForecast = weather?.dailyForecast?.[0];
  const rainProb = todayForecast?.precipitationProbability ?? 0;
  const temp = weather ? Math.round(weather.temperature) : null;
  const uv = weather?.uvIndex ?? todayForecast?.uvIndexMax ?? null;
  const wind = weather ? Math.round(weather.windSpeed) : null;
  const wave = weather?.waveHeight ?? null;
  const tideInfo = tides?.current;

  const isRainy = Boolean(weather && (weather.weatherCode >= 51 || rainProb >= 40));
  const isCloudy = Boolean(weather && !isRainy && weather.weatherCode >= 2);
  const isHotOrHighUv = Boolean((uv !== null && uv >= 7) || (temp !== null && temp >= 30));

  const weatherIcon = isRainy ? (
    <UmbrellaRainVectorIcon />
  ) : isCloudy ? (
    <PartlyCloudyVectorIcon />
  ) : (
    <SunVectorIcon />
  );

  const weatherText = isRainy
    ? `Rain chance is ${rainProb}% today. Bring an umbrella or dry bag.`
    : weather
      ? `${weather.conditionLabel} today (${temp}°C). Great time to check the shore.`
      : 'Check today\u2019s weather before your beach trip.';

  const seaText =
    wind !== null
      ? `Wind is ${wind} km/h${wave !== null ? ` with ${wave.toFixed(1)} m waves` : ''}. Watch the tide and swim safely.`
      : tideInfo?.trend
        ? `Tide is currently ${tideInfo.trend}. Stay inside safe swimming areas.`
        : 'Be mindful of sea conditions and resort safety signs.';

  const shoreText = 'Bring a garbage bag for your trash and help keep Binongkalan clean.';

  const essentialsIcon = isHotOrHighUv ? (
    <SunscreenSunglassesVectorIcon />
  ) : (
    <WaterBottleVectorIcon />
  );

  const essentialsText = isRainy
    ? 'Pack a drinking bottle, towel, and dry extra clothes in your bag.'
    : isHotOrHighUv
      ? 'Bring a drinking bottle, sunscreen lotion, and sunglasses for the sun.'
      : 'Bring a drinking bottle, sunglasses, and sunscreen lotion for your trip.';

  return [
    { id: 'weather', icon: weatherIcon, text: weatherText },
    { id: 'sea', icon: <LifeVestVectorIcon />, text: seaText },
    { id: 'shore', icon: <GarbageBagVectorIcon />, text: shoreText },
    { id: 'essentials', icon: essentialsIcon, text: essentialsText },
  ];
}

export default function AuthenticatedHomePage() {
  const router = useRouter();
  const [user, setUser] = useState<{ id: string; fullname?: string; email?: string } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const showHomeSkeleton = useDelayedLoading(!authChecked, 300);
  const [beaches, setBeaches] = useState<BeachRecord[]>([]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [tides, setTides] = useState<TideApiResponse | null>(null);
  const [applicationStatus, setApplicationStatus] = useState<ApplicationStatus>({ status: 'none' });
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/session', { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (data?.user) {
          setUser(data.user);
        } else {
          router.replace('/login?redirect=/home');
        }
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        router.replace('/login?redirect=/home');
      });

    return () => {
      active = false;
    };
  }, [router]);

  const loadContent = async () => {
    try {
      const [bRes, wRes, tRes, aRes] = await Promise.all([
        fetch('/api/beaches', { cache: 'no-store' }),
        fetch('/api/weather', { cache: 'no-store' }),
        fetch('/api/tides', { cache: 'no-store' }),
        fetch('/api/applications/status', { cache: 'no-store' }),
      ]);
      if (bRes.ok) {
        const bData = await bRes.json();
        if (Array.isArray(bData)) setBeaches(bData);
      }
      if (wRes.ok) {
        const wData = await wRes.json();
        if (wData) setWeather(wData);
      }
      if (tRes.ok) {
        const tData = await tRes.json();
        if (tData) setTides(tData);
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        if (aData?.application) {
          setApplicationStatus({
            status: aData.application.status || 'none',
            submittedAt: aData.application.createdat,
            applicationId: aData.application.id,
          });
        }
      }
    } catch (err) {
      console.error('Failed to load home content:', err);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadContent();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useRealtimeSync(() => {
    void loadContent();
  });

  const displayName = formatFirstName(user?.fullname, user?.email);
  const greeting = getBisayaGreeting(displayName);
  const simpleReminders = useMemo(
    () => buildSimpleCoastalReminders(weather, tides),
    [weather, tides]
  );

  const matchingBeaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return beaches
      .filter((b) => b.name.toLowerCase().includes(q))
      .slice(0, 5);
  }, [beaches, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (matchingBeaches.length > 0) {
      router.push(`/beaches/${matchingBeaches[0].slug}`);
    } else {
      router.push('/beaches');
    }
  };

  if (!authChecked) {
    if (!showHomeSkeleton) {
      return <div className="min-h-screen bg-[var(--color-bg)]" aria-hidden="true" />;
    }
    return (
      <div className="min-h-screen bg-[var(--color-bg)]" aria-busy="true" aria-label="Loading homepage">
        <div className="skeleton h-[460px] sm:h-[520px] w-full !rounded-none" />
        <div className="max-w-7xl mx-auto px-7 sm:px-8 lg:px-8 py-10 space-y-10">
          <div className="skeleton h-64 sm:h-72 w-full !rounded-3xl" />
          <div className="ui-card container-box space-y-4">
            <div className="skeleton h-6 w-56" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="skeleton h-32 w-full !rounded-2xl" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* ═══ 1. HERO SECTION ═══ */}
      <section className="relative w-full min-h-[460px] sm:min-h-[520px] flex items-center justify-center overflow-hidden">
        <Image
          src="/homecover.jpg"
          alt="Binongkalan beach shoreline"
          fill
          priority
          quality={100}
          className="object-cover object-center"
          sizes="(max-width: 767px) 200vw, 100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/65" />

        <div className="relative z-10 w-full max-w-2xl mx-auto px-7 sm:px-8 py-16 text-center space-y-5">
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] text-white tracking-tight drop-shadow-sm">
            {greeting}
          </h1>

          <p className="text-[length:var(--font-body)] text-white/90 max-w-lg mx-auto leading-[1.6]">
            Search for a beach below, or click Explore Beaches to discover spots in Binongkalan.
          </p>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="relative max-w-lg mx-auto">
            <div className="flex items-center rounded-full bg-[var(--field-bg)] shadow-lg border border-[var(--field-border)] px-3.5 sm:px-4 py-1.5 transition-[border-color,box-shadow] focus-within:border-[var(--field-focus)] focus-within:ring-2 focus-within:ring-[var(--field-focus)]/20">
              <Search className="w-4 h-4 text-[var(--field-placeholder)] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search beaches in Binongkalan"
                aria-label="Search beaches in Binongkalan"
                className="w-full !border-0 !bg-transparent !rounded-none !shadow-none !outline-none px-2.5 sm:px-3 py-2 text-[length:var(--font-input)] text-[var(--field-text)] placeholder:text-[var(--field-placeholder)]"
              />
              <button
                type="submit"
                className="btn-secondary min-h-10 rounded-full !px-4 !py-1.5 text-[length:var(--font-button)] shrink-0"
              >
                Search
              </button>
            </div>

            {matchingBeaches.length > 0 && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xl overflow-hidden text-left z-30">
                {matchingBeaches.map((b) => (
                  <Link
                    key={b.id}
                    href={`/beaches/${b.slug}`}
                    className="flex min-h-11 items-center justify-between px-4 py-2.5 text-[length:var(--font-card-body)] text-[var(--color-title)] hover:bg-[var(--color-bg)] transition-colors"
                  >
                    <span className="font-medium">{b.name}</span>
                    <ArrowRight className="w-4 h-4 text-[var(--color-text-secondary)]" />
                  </Link>
                ))}
              </div>
            )}
          </form>

          {/* Explore Beaches CTA below Search Bar */}
          <div className="pt-1">
            <Link
              href="/beaches"
              className="btn-primary rounded-full !px-7 gap-2"
            >
              <span>Explore Beaches</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ═══ MAIN DASHBOARD CONTAINER ═══ */}
      <div className="max-w-6xl mx-auto px-7 sm:px-8 lg:px-8 py-10 space-y-10">
        {/* ═══ 2. WEATHER CARD WITH LAYERED OCEAN WAVES ═══ */}
        <section aria-label="Coastal weather">
          <div
            className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${getWeatherBackdropClass(
              weather?.weatherCode
            )} text-white p-6 sm:p-8 shadow-lg`}
          >
            {/* Soft sky glow */}
            <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-white/15 blur-3xl" />

            {/* Layered Ocean Waves Vector at Bottom */}
            <svg
              viewBox="0 0 1200 120"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-14 sm:h-20 opacity-30"
              aria-hidden="true"
            >
              <path
                d="M0,65 C220,110 420,25 650,65 C880,105 1040,40 1200,70 L1200,120 L0,120 Z"
                fill="#7DD3FC"
              />
              <path
                d="M0,85 C260,45 480,115 760,80 C980,52 1100,90 1200,82 L1200,120 L0,120 Z"
                fill="#BAE6FD"
              />
            </svg>

            {/* Top Bar */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-white/15">
              <div className="flex items-center gap-2 text-[length:var(--font-label)] text-white/95">
                <MapPin className="w-4 h-4 text-white shrink-0" />
                <span className="font-semibold text-white">Binongkalan, Catmon, Cebu</span>
              </div>

              <Link
                href="/weather"
                className="btn-secondary min-h-10 !border-white !text-white hover:!bg-white/15 rounded-full text-[length:var(--font-button)] gap-1.5"
              >
                <span>View Weather Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Weather Hero */}
            <div className="relative z-10 pt-6 pb-2 flex flex-col lg:flex-row lg:items-center justify-between gap-7">
              <div className="flex items-center gap-5">
                <WeatherIcon
                  code={weather?.weatherCode ?? 0}
                  alt={weather?.conditionLabel || 'Current weather'}
                  className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 drop-shadow-[0_12px_24px_rgba(0,0,0,0.25)]"
                />
                <div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-4xl lg:text-5xl font-light tracking-tight text-white">
                      {weather ? `${Math.round(weather.temperature)}°C` : '\u2014'}
                    </span>
                    <span className="text-[length:var(--font-h3)] font-medium text-white/95">
                      {weather ? weather.conditionLabel : 'Loading forecast...'}
                    </span>
                  </div>
                  <p className="text-[length:var(--font-card-body)] text-white/85 mt-1.5">
                    {weather
                      ? `Feels like ${weather.heatIndex?.heatIndexCelsius ? Math.round(weather.heatIndex.heatIndexCelsius) : Math.round(weather.temperature)}°C${
                          weather.dailyForecast?.[0]
                            ? `  •  High ${Math.round(weather.dailyForecast[0].high)}°  •  Low ${Math.round(weather.dailyForecast[0].low)}°`
                            : ''
                        }`
                      : 'Loading Binongkalan, Catmon weather data'}
                  </p>
                </div>
              </div>

              {/* Clean Metric Columns with Accurate Icons */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 lg:min-w-[440px] divide-y-0 sm:divide-x divide-white/20">
                <div className="px-3 py-2 text-center">
                  <div className="flex justify-center mb-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/weather-icons/humidity.svg" alt="" className="w-7 h-7" />
                  </div>
                  <p className="text-[length:var(--font-label)] font-medium text-white/80">Humidity</p>
                  <p className="text-[length:var(--font-h3)] font-semibold text-white mt-0.5">
                    {weather ? `${weather.relativeHumidity}%` : '\u2014'}
                  </p>
                </div>

                <div className="px-3 py-2 text-center">
                  <div className="flex justify-center mb-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/weather-icons/wind.svg" alt="" className="w-7 h-7" />
                  </div>
                  <p className="text-[length:var(--font-label)] font-medium text-white/80">Wind</p>
                  <p className="text-[length:var(--font-h3)] font-semibold text-white mt-0.5">
                    {weather ? `${Math.round(weather.windSpeed)} km/h` : '\u2014'}
                  </p>
                </div>

                <div className="px-3 py-2 text-center">
                  <div className="flex justify-center mb-1">
                    <svg viewBox="0 0 32 32" className="w-7 h-7" aria-hidden="true">
                      <path
                        d="M3 18c2.5-6 7.5-10 13.5-10 4.2 0 7 2.2 7 5 0 2-1.7 3.5-3.8 3.5-1.6 0-2.8-1-2.8-2.3 0-1 .7-1.8 1.6-2-.7-.8-1.8-1.2-3.1-1.2-3.7 0-6.7 3-8 7H3Z"
                        fill="#FFFFFF"
                        opacity="0.95"
                      />
                      <path
                        d="M3 22.5c3.5-2 6.5-2 10 0s6.5 2 10 0c1.8-1 3.5-1.5 5-1.5"
                        stroke="#BAE6FD"
                        strokeWidth="2.3"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </svg>
                  </div>
                  <p className="text-[length:var(--font-label)] font-medium text-white/80">Waves</p>
                  <p className="text-[length:var(--font-h3)] font-semibold text-white mt-0.5">
                    {weather?.waveHeight !== null && weather?.waveHeight !== undefined
                      ? `${weather.waveHeight.toFixed(1)} m`
                      : 'Calm'}
                  </p>
                </div>

                <div className="px-3 py-2 text-center">
                  <div className="flex justify-center mb-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/weather-icons/uv-index.svg" alt="" className="w-7 h-7" />
                  </div>
                  <p className="text-[length:var(--font-label)] font-medium text-white/80">UV Index</p>
                  <p className="text-[length:var(--font-h3)] font-semibold text-white mt-0.5">
                    {weather?.uvIndex !== null && weather?.uvIndex !== undefined
                      ? weather.uvIndex.toFixed(1)
                      : '\u2014'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══ 3. INTERACTIVE 4-DAY BEACH PLANNER ═══ */}
        <HomeBeachPlanner weather={weather} />

        {/* ═══ 4. BEFORE YOU HIT THE BEACH ═══ */}
        <section aria-label="Coastal reminders">
          <div className="ui-surface overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 text-center sm:text-left">
              <h2 className="ui-card-title">
                Before You Hit the Beach
              </h2>
              <span className="ui-card-body">
                Simple reminders for today&apos;s forecast
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)]">
              {simpleReminders.map((item) => (
                <div key={item.id} className="px-5 py-4 sm:py-5 flex items-center gap-3.5">
                  {item.icon}
                  <p className="ui-card-body text-[var(--color-text)] font-medium leading-snug">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* ═══ 5. FULL-WIDTH BEACH OWNER PARTNERSHIP SECTION (CENTERED) ═══ */}
      <section
        aria-label="Partner with Dagat Ta Bai"
        className="relative w-full bg-[#144679] text-white overflow-hidden"
      >
        <Image
          src="/apply.jpg"
          alt="Binongkalan, Catmon Beach Resort"
          fill
          quality={100}
          className="object-cover object-center opacity-40"
          sizes="(max-width: 767px) 220vw, 100vw"
        />
        <div className="absolute inset-0 bg-[#144679]/85" />
        <div className="absolute inset-0 hidden dark:block bg-black/55 pointer-events-none" />

        <div className="relative z-10 max-w-3xl mx-auto px-7 sm:px-8 lg:px-8 py-14 sm:py-16 lg:py-20 flex flex-col items-center text-center justify-center gap-5">
          <div className="space-y-2.5">
            <span className="inline-block text-[length:var(--font-label)] font-semibold uppercase tracking-[0.22em] text-white/85">
              Partner With Dagat Ta Bai
            </span>
            <h2 className="text-[length:var(--font-h2)] font-bold text-white leading-tight">
              Own a Beach or Resort in Binongkalan?
            </h2>
            <p className="text-[length:var(--font-body)] text-white/90 leading-[1.6] max-w-xl mx-auto">
              Showcase your cottages, entrance fees, and 360° virtual tours so more travelers can discover your destination.
            </p>
          </div>

          <div>
            {applicationStatus.status === 'none' ? (
              <Link
                href="/apply"
                className="btn-secondary !border-white !text-white hover:!bg-white/15 rounded-full !px-7 gap-2"
              >
                <span>Apply as Beach Owner</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                href="/apply/status"
                className="inline-flex items-center gap-2.5 px-5 py-3 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 transition-colors"
              >
                {applicationStatus.status === 'pending' && <Clock className="w-4 h-4 text-amber-400" />}
                {applicationStatus.status === 'approved' && <CheckCircle className="w-4 h-4 text-green-400" />}
                {applicationStatus.status === 'rejected' && <XCircle className="w-4 h-4 text-red-400" />}
                <span className="text-[length:var(--font-button)] font-semibold capitalize">
                  Application {applicationStatus.status}
                </span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
