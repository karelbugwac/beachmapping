'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  MapPin,
  ArrowRight,
  Search,
} from 'lucide-react';
import { useRealtimeSync } from '@/lib/realtime-sync';
import type { BeachRecord } from '@/lib/db/beaches';
import type { WeatherData } from '@/lib/services/weather';
import type { TideExtreme } from '@/lib/services/tideinterpolation';
import { calculateCurrentTide, type CurrentTideState } from '@/lib/services/tideinterpolation';
import { getActivityAssessments } from '@/lib/services/coastal-guidance';
import { HomeBeachPlanner } from '@/components/homebeachplanner';
import { WeatherIcon } from '@/components/weathericon';
import {
  SunVectorIcon,
  StormVectorIcon,
  UmbrellaRainVectorIcon,
  PartlyCloudyVectorIcon,
  NightMoonVectorIcon,
  LifeVestVectorIcon,
  WaveTideVectorIcon,
  WindVectorIcon,
  WaterBottleVectorIcon,
  SunscreenSunglassesVectorIcon,
  SlipperCoralVectorIcon,
} from '@/components/coastal-tip-icons';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';
import { ApplicationStatusTracker } from '@/components/owner/application-status-tracker';

interface TideApiResponse {
  extremes?: TideExtreme[];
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
  status: 'pending' | 'under_review' | 'for_approval' | 'approved' | 'rejected' | 'needs_changes' | 'none';
  submittedAt?: string;
  applicationId?: string;
  statusUpdatedAt?: string;
  rejectionReason?: string;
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

function getWeatherBackdropClass(code: number | undefined, isNight = false): string {
  if (isNight) {
    return 'from-[#0A1A2C] via-[#14304A] to-[#1E4A68] dark:from-[#040C14] dark:via-[#0A1A2C] dark:to-[#10273C]';
  }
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

function formatTideTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function buildSimpleCoastalReminders(
  weather: WeatherData | null,
  tides: TideApiResponse | null,
  currentTide: CurrentTideState | null
) {
  const todayForecast = weather?.dailyForecast?.[0];
  const rainProb = weather?.precipitationProbability ?? null;
  const temp = weather ? Math.round(weather.temperature) : null;
  const feelsLike = weather?.heatIndex?.heatIndexCelsius
    ? Math.round(weather.heatIndex.heatIndexCelsius)
    : temp;
  const uv = weather?.uvIndex ?? todayForecast?.uvIndexMax ?? null;
  const wind = weather ? Math.round(weather.windSpeed) : null;
  const wave = weather?.waveHeight ?? null;
  const isNight = weather ? !weather.isDay : false;

  const isStorm = Boolean(weather && weather.weatherCode >= 95);
  const isRainy = Boolean(weather && !isStorm && (weather.weatherCode >= 51 || (rainProb !== null && rainProb >= 40)));
  const isCloudy = Boolean(weather && !isStorm && !isRainy && weather.weatherCode >= 2);
  const isHotOrHighUv = Boolean(
    !isNight && ((uv !== null && uv >= 7) || (feelsLike !== null && feelsLike >= 34) || (temp !== null && temp >= 31))
  );
  const roughSea = Boolean((wave !== null && wave >= 1.2) || (wind !== null && wind >= 25));

  const weatherIcon = isStorm ? (
    <StormVectorIcon />
  ) : isRainy ? (
    <UmbrellaRainVectorIcon />
  ) : isNight ? (
    <NightMoonVectorIcon />
  ) : isCloudy ? (
    <PartlyCloudyVectorIcon />
  ) : (
    <SunVectorIcon />
  );

  const weatherText = isStorm
    ? 'Thunderstorm alert nearby. Stay indoors and avoid open water until storms pass.'
    : isRainy
      ? `${rainProb !== null ? `Rain probability is ${rainProb}%` : 'Rain is likely'} (${weather?.conditionLabel?.toLowerCase()}). Book a covered cottage and pack rain protection.`
      : isNight
        ? `Evening coastal weather is ${temp ?? '--'}°C (${weather?.conditionLabel?.toLowerCase() ?? 'clear'}). Enjoy the sea breeze safely.`
        : isHotOrHighUv
          ? `Hot sun ahead (feels like ${feelsLike}°C${uv !== null ? `, UV ${uv.toFixed(0)}` : ''}). Seek shade between 11 AM and 3 PM.`
          : weather
            ? `${weather.conditionLabel} skies at ${temp}°C. Great visibility for swimming and coastal walks.`
            : 'Check today\u2019s live sky condition before heading to the shore.';

  const nextExtreme = currentTide?.nextExtreme ?? tides?.current?.nextExtreme;
  const nextTideTime = formatTideTime(nextExtreme?.time);
  const seaIcon = roughSea ? <WaveTideVectorIcon /> : wind !== null && wind >= 18 ? <WindVectorIcon /> : <LifeVestVectorIcon />;

  const seaText = roughSea
    ? `Breezy ${wind ?? '--'} km/h winds${wave !== null ? ` and ${wave.toFixed(1)} m waves` : ''}. Swim near shore and wear a life vest for kayaking.`
    : currentTide
      ? `Tide is ${currentTide.status.toLowerCase()} (${currentTide.currentHeight.toFixed(1)} m)${
          nextExtreme && nextTideTime
            ? `, heading to ${nextExtreme.type} tide around ${nextTideTime}`
            : ''
        }.`
      : wind !== null
        ? `Light ${wind} km/h wind${wave !== null ? ` with ${wave.toFixed(1)} m waves` : ''}. Stay inside resort swim zones.`
        : 'Observe resort boundary buoys and tide depth before entering the water.';

  const isNearLowTide = Boolean(
    currentTide &&
      ((currentTide.previousExtreme.type === 'low' && currentTide.percentageBetween < 45) ||
        (currentTide.nextExtreme.type === 'low' && currentTide.percentageBetween >= 55))
  );
  const shoreText = isRainy || isStorm
    ? 'Wet stairs, pebbles, and rocky paths get slippery during showers. Wear non-slip sandals.'
    : isNearLowTide
      ? 'Near low tide: shallow corals and sharp pebbles may be exposed. Wear aqua shoes and avoid stepping on reefs.'
      : isHotOrHighUv
        ? 'Midday sand and pebbles heat up quickly. Wear sandals and use reef-safe sunscreen before wading.'
        : 'Binongkalan shores mix sand and pebbles. Wear aqua shoes for rocky coves and keep the shore litter-free.';

  const essentialsIcon = isRainy || isStorm
    ? <UmbrellaRainVectorIcon />
    : isHotOrHighUv
      ? <SunscreenSunglassesVectorIcon />
      : <WaterBottleVectorIcon />;

  const essentialsText = isStorm || isRainy
    ? 'Pack a waterproof phone pouch, dry bag, towel, and extra dry clothes.'
    : isNight
      ? 'Bring drinking water, a light windbreaker for sea breeze, and a flashlight for dim paths.'
      : isHotOrHighUv
        ? `Bring 1L+ cold drinking water, SPF 50+ sunscreen, and sunglasses for ${feelsLike ?? temp}°C heat.`
        : 'Pack drinking water, a towel, and light sun protection for a comfortable beach day.';

  return [
    { id: 'weather', icon: weatherIcon, text: weatherText },
    { id: 'sea', icon: seaIcon, text: seaText },
    { id: 'shore', icon: <SlipperCoralVectorIcon />, text: shoreText },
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
            statusUpdatedAt: aData.application.statusupdatedat,
            rejectionReason: aData.application.rejectionreason,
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
  const currentTide = useMemo(
    () => (tides?.extremes && tides.extremes.length >= 2 ? calculateCurrentTide(tides.extremes, new Date()) : null),
    [tides]
  );
  const activityAssessments = useMemo(
    () => getActivityAssessments(weather, currentTide),
    [weather, currentTide]
  );
  const hasCautionAlert = useMemo(
    () => activityAssessments.some((item) => item.status === 'Use caution'),
    [activityAssessments]
  );
  const simpleReminders = useMemo(
    () => buildSimpleCoastalReminders(weather, tides, currentTide),
    [weather, tides, currentTide]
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

          <form onSubmit={handleSearchSubmit} className="relative max-w-lg mx-auto">
            <div className="flex items-center rounded-full bg-[var(--field-bg)] shadow-lg border border-[var(--field-border)] pl-4 pr-1.5 py-1.5 transition-[border-color,box-shadow] focus-within:border-[var(--field-focus)] focus-within:ring-2 focus-within:ring-[var(--field-focus)]/20">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search beaches in Binongkalan"
                aria-label="Search beaches in Binongkalan"
                className="w-full !border-0 !bg-transparent !rounded-none !shadow-none !outline-none px-1.5 sm:px-2 py-2 text-[length:var(--font-input)] text-[var(--field-text)] placeholder:text-[var(--field-placeholder)]"
              />
              <button
                type="submit"
                aria-label="Search beaches"
                className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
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

      <div className="max-w-6xl mx-auto px-4 sm:px-8 lg:px-8 py-8 sm:py-10 space-y-8 sm:space-y-10">
        <section aria-label="Coastal weather">
          <div
            className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${getWeatherBackdropClass(
              weather?.weatherCode,
              weather ? !weather.isDay : false
            )} text-white p-5 sm:p-8 shadow-lg`}
          >
            <div className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-white/15 blur-3xl" />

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

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-white/15">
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

            <div className="relative z-10 pt-5 sm:pt-6 pb-2 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-7">
              <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                <WeatherIcon
                  code={weather?.weatherCode ?? 0}
                  rainProbability={weather?.precipitationProbability}
                  isNight={weather ? !weather.isDay : false}
                  alt={weather?.conditionLabel || 'Current weather'}
                  className="w-16 h-16 sm:w-24 sm:h-24 shrink-0 drop-shadow-[0_12px_24px_rgba(0,0,0,0.25)]"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="text-3xl sm:text-4xl lg:text-5xl font-light tracking-tight text-white">
                      {weather ? `${Math.round(weather.temperature)}°C` : '\u2014'}
                    </span>
                    <span className="text-[length:var(--font-h3)] font-medium text-white/95">
                      {weather ? weather.conditionLabel : 'Loading forecast...'}
                    </span>
                  </div>
                  {weather ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--font-card-body)] text-white/90">
                      <span className="whitespace-nowrap">
                        Feels like {weather.heatIndex?.heatIndexCelsius ? Math.round(weather.heatIndex.heatIndexCelsius) : Math.round(weather.temperature)}°C
                      </span>
                      {weather.dailyForecast?.[0] && (
                        <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-white/15 px-2.5 py-0.5 text-[length:var(--font-label)] font-medium text-white">
                          <span>H: {Math.round(weather.dailyForecast[0].high)}°</span>
                          <span aria-hidden="true" className="opacity-60">•</span>
                          <span>L: {Math.round(weather.dailyForecast[0].low)}°</span>
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-[length:var(--font-card-body)] text-white/85">
                      Loading Binongkalan, Catmon weather data
                    </p>
                  )}
                </div>
              </div>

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

        <section aria-label="Weather Alert">
          <div className="ui-surface overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="ui-card-title">Weather Alert</h2>
                <p className="ui-card-body text-[var(--color-text-secondary)]">
                  Live beach activity feasibility for Binongkalan. Always check with resort staff before entering the water.
                </p>
              </div>
              {weather && (
                <span
                  className={`w-fit shrink-0 rounded-full px-3 py-1 text-[length:var(--font-label)] font-semibold ${
                    hasCautionAlert
                      ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-neutral-800 dark:text-amber-200 dark:border-[var(--color-border)]'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  }`}
                >
                  {hasCautionAlert ? 'Caution Advisory' : 'Fair Conditions'}
                </span>
              )}
            </div>

            <div className="p-4 sm:p-6">
              {activityAssessments.length === 0 ? (
                <p className="rounded-xl bg-[var(--color-bg)] p-4 ui-card-body text-[var(--color-text-secondary)]">
                  Weather alerts are loading from live coastal readings...
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activityAssessments.map((item) => {
                    const alertIcon =
                      item.activity === 'Swimming' ? <LifeVestVectorIcon /> :
                      item.activity === 'Snorkeling' ? <WaveTideVectorIcon /> :
                      item.activity === 'Shoreline walking' ? <SlipperCoralVectorIcon /> :
                      <WindVectorIcon />;
                    return (
                    <div
                      key={item.activity}
                      className="flex flex-col gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="shrink-0">{alertIcon}</span>
                        <div className="min-w-0">
                          <div className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                            {item.activity}
                          </div>
                          <div className="mt-0.5 break-words ui-card-body text-[var(--color-text-secondary)]">
                            {item.note}
                          </div>
                        </div>
                      </div>
                      <span className={`w-fit shrink-0 rounded-full px-3 py-1 text-[length:var(--font-label)] font-semibold ${item.statusStyle}`}>
                        {item.status}
                      </span>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        <HomeBeachPlanner weather={weather} />

        <section aria-label="Before you hit the beach">
          <div className="ui-surface overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 text-center sm:text-left">
              <h2 className="ui-card-title">
                Before You Hit the Beach
              </h2>
              <span className="ui-card-body text-[var(--color-text-secondary)]">
                Live tips based on today&apos;s weather &amp; tide
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)]">
              {simpleReminders.map((item) => (
                <div key={item.id} className="px-4 sm:px-5 py-4 sm:py-5 flex items-center gap-3.5 min-w-0">
                  {item.icon}
                  <p className="ui-card-body text-[var(--color-text)] font-medium leading-snug break-words">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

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
            {applicationStatus.status === 'none' ? (
              <>
                <h2 className="text-[length:var(--font-h2)] font-bold text-white leading-tight">
                  Own a Beach or Resort in Binongkalan?
                </h2>
                <p className="text-[length:var(--font-body)] text-white/90 leading-[1.6] max-w-xl mx-auto">
                  Showcase your cottages, entrance fees, and 360° virtual tours so more travelers can discover your destination.
                </p>
              </>
            ) : applicationStatus.status === 'approved' ? (
              <>
                <h2 className="text-[length:var(--font-h2)] font-bold text-white leading-tight">
                  Manage Your Resort
                </h2>
                <p className="text-[length:var(--font-body)] text-white/90 leading-[1.6] max-w-xl mx-auto">
                  Your application has been approved. Access your beach owner dashboard to manage your resort.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-[length:var(--font-h2)] font-bold text-white leading-tight">
                  Your Beach Owner Application
                </h2>
                <p className="text-[length:var(--font-body)] text-white/90 leading-[1.6] max-w-xl mx-auto">
                  Track the progress of your application below.
                </p>
              </>
            )}
          </div>

          {applicationStatus.status === 'none' ? (
            <div>
              <Link
                href="/apply"
                className="btn-secondary !border-white !text-white hover:!bg-white/15 rounded-full !px-7 gap-2"
              >
                <span>Apply as Beach Owner</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : applicationStatus.status === 'approved' ? (
            <div>
              <Link
                href="/owner/dashboard"
                className="btn-secondary !border-white !text-white hover:!bg-white/15 rounded-full !px-7 gap-2"
              >
                <span>Manage Your Resort</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="w-full max-w-2xl">
              <ApplicationStatusTracker
                status={applicationStatus.status}
                submittedAt={applicationStatus.submittedAt}
                statusUpdatedAt={applicationStatus.statusUpdatedAt}
                rejectionReason={applicationStatus.rejectionReason}
                applicationId={applicationStatus.applicationId}
              />
              {applicationStatus.status === 'rejected' && (
                <div className="mt-4">
                  <Link
                    href="/apply"
                    className="btn-secondary !border-white !text-white hover:!bg-white/15 rounded-full !px-7 gap-2"
                  >
                    <span>Apply Again</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
              {applicationStatus.status === 'needs_changes' && (
                <div className="mt-4">
                  <Link
                    href={`/apply?applicationId=${applicationStatus.applicationId}`}
                    className="btn-secondary !border-white !text-white hover:!bg-white/15 rounded-full !px-7 gap-2"
                  >
                    <span>Update Application</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
