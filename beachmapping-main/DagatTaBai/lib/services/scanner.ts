import { createAdminClient } from '@/lib/supabase/server';
import { getAllBeaches, type BeachRecord } from '@/lib/db/beaches';
import { getOpeningStatus, formatOpeningHoursGroups } from '@/lib/utils/opening-status';
import { fetchLiveWeather, type WeatherData } from '@/lib/services/weather';
import { fetchOpenWatersTides, type OpenWatersTidesResult } from '@/lib/services/tides';
import { calculateCurrentTide, type TideExtreme } from '@/lib/services/tideinterpolation';
import { haversineDistanceKm } from '@/lib/utils/distance';
import { getValidBeachCoordinates } from '@/lib/utils/beach-coordinates';
import {
  detectLanguage,
  detectBeachesInText,
  type BeachKey,
} from '@/lib/services/baiknowledge';

// Exact Barangay Binongkalan coordinates matching /weather, /api/weather, and /api/tides
export const BINONGKALAN_LATITUDE = 10.6865;
export const BINONGKALAN_LONGITUDE = 124.0152;

export interface ScannedCottage {
  beachid: string;
  name: string;
  description: string;
  price: string | null;
  capacity: string | null;
}

export interface ScannedFacility {
  beachid: string;
  name: string;
  category: string;
  description: string;
  price: string | null;
  ratesText: string;
}

export interface ScannedPost {
  beachid: string;
  caption: string;
  createdat: string;
}

export interface ScannedReview {
  beachid: string;
  rating: number;
  comment: string;
  createdat: string;
}

export interface EnrichedSystemBeach {
  record: BeachRecord;
  key: BeachKey | null;
  openStatusNow: { state: string; label: string; detail: string };
  formattedHours: string;
  cottages: ScannedCottage[];
  facilities: ScannedFacility[];
  posts: ScannedPost[];
  reviews: ScannedReview[];
  reviewCount: number;
}

export interface SystemScanSnapshot {
  beaches: EnrichedSystemBeach[];
  platformReviewsCount: number;
  weather: WeatherData | null;
  tides: OpenWatersTidesResult | null;
  scannedAt: number;
}

const SCAN_FRESH_TTL_MS = 2 * 60 * 1000; // 2-minute fresh cache
const SCAN_STALE_TTL_MS = 15 * 60 * 1000; // 15-minute stale-while-revalidate window
const LIVE_WEATHER_TIDE_TIMEOUT_MS = 900; // Fast background snapshot timeout so normal chat never stalls
const ON_DEMAND_WEATHER_TIDE_TIMEOUT_MS = 3500; // Wait slightly longer only when user explicitly asks weather/tides

const globalForScanner = globalThis as unknown as {
  __dagatSystemScanCache?: { data: SystemScanSnapshot; freshUntil: number; staleUntil: number };
  __dagatSystemScanInFlight?: Promise<SystemScanSnapshot> | null;
  __dagatFormattedBeachesPromptCache?: { scannedAt: number; text: string };
};

function mapBeachNameToKey(name: string): BeachKey | null {
  const lower = name.toLowerCase();
  if (lower.includes('rañola') || lower.includes('ranola') || lower.includes('raniola')) return 'ranola';
  if (lower.includes('lite bay') || lower.includes('litebay') || lower.includes('light bay')) return 'litebay';
  if (lower.includes('majestique') || lower.includes('majestic')) return 'majestique';
  if (lower.includes('hinagdan')) return 'hinagdan';
  return null;
}

function formatRatesArray(rates: unknown): string {
  if (!Array.isArray(rates) || rates.length === 0) return '';
  return rates
    .map((r: unknown) => {
      if (!r || typeof r !== 'object') return '';
      const entry = r as { label?: string; key?: string; amount?: number | null };
      const label = entry.label || entry.key || 'Fee';
      const amt = entry.amount == null || entry.amount === 0 ? 'Free' : `₱${entry.amount}`;
      return `${label}: ${amt}`;
    })
    .filter(Boolean)
    .join(', ');
}

function formatTideTimeManila(isoTime: string): string {
  try {
    const d = new Date(isoTime);
    if (!Number.isFinite(d.getTime())) return isoTime;
    return d.toLocaleTimeString('en-US', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return isoTime;
  }
}

function getManilaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function formatManilaReadableDate(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00+08:00`);
  if (!Number.isFinite(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatWeatherClockTime(value: string | null): string | null {
  if (!value) return null;
  const parsed = /(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    ? new Date(value)
    : new Date(`${value}:00+08:00`);
  if (!Number.isFinite(parsed.getTime())) return null;
  return parsed.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function getWindCompassDirection(degrees: number): string {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(degrees / 22.5) % 16;
  return directions[index] || 'N';
}

function getAirQualityLabel(usAqi: number): string {
  if (usAqi <= 50) return 'Good';
  if (usAqi <= 100) return 'Moderate';
  if (usAqi <= 150) return 'Unhealthy for sensitive groups';
  if (usAqi <= 200) return 'Unhealthy';
  if (usAqi <= 300) return 'Very unhealthy';
  return 'Hazardous';
}

function hasCurrentOrUpcomingTides(extremes: TideExtreme[], now: Date): boolean {
  const todayKey = getManilaDateKey(now);
  return extremes.some((e) => {
    const d = new Date(e.time);
    return Number.isFinite(d.getTime()) && getManilaDateKey(d) >= todayKey;
  });
}

type ScannerUntypedClient = {
  from: (table: string) => {
    select: (cols: string, opts?: Record<string, unknown>) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
};

interface RawCottageRow {
  beachid: string;
  name?: string | null;
  description?: string | null;
  price?: number | string | null;
  capacitylabel?: string | null;
  capacity?: number | null;
}

interface RawFacilityRow {
  beachid: string;
  name?: string | null;
  category?: string | null;
  description?: string | null;
  price?: number | string | null;
  pricelabel?: string | null;
  rates?: unknown;
}

interface RawPostRow {
  beachid: string;
  caption?: string | null;
  createdat?: string | null;
}

interface RawReviewRow {
  beachid: string;
  rating?: number | null;
  comment?: string | null;
  createdat?: string | null;
}

async function fetchLiveSystemSnapshotFresh(): Promise<SystemScanSnapshot> {
  const now = Date.now();
  const admin = (() => {
    try {
      return createAdminClient() as unknown as ScannerUntypedClient;
    } catch {
      return null;
    }
  })();

  const [
    beachesResult,
    weatherResult,
    tidesResult,
    cRes,
    fRes,
    pRes,
    rRes,
    prRes,
    snapRes,
  ] = await Promise.allSettled([
    getAllBeaches(),
    Promise.race([
      fetchLiveWeather(BINONGKALAN_LATITUDE, BINONGKALAN_LONGITUDE),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), LIVE_WEATHER_TIDE_TIMEOUT_MS)),
    ]),
    Promise.race([
      fetchOpenWatersTides(BINONGKALAN_LATITUDE, BINONGKALAN_LONGITUDE),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), LIVE_WEATHER_TIDE_TIMEOUT_MS)),
    ]),
    admin
      ? admin
          .from('cottages')
          .select('beachid, name, description, price, capacitylabel, capacity, isavailable')
          .eq('isavailable', true)
      : Promise.resolve({ data: [] }),
    admin
      ? admin
          .from('facilities')
          .select('beachid, name, category, description, price, pricelabel, rates, isavailable')
          .eq('isavailable', true)
      : Promise.resolve({ data: [] }),
    admin
      ? admin
          .from('beachposts')
          .select('beachid, caption, createdat, status')
          .eq('status', 'published')
          .order('createdat', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
    admin
      ? admin
          .from('beachreviews')
          .select('beachid, rating, comment, createdat')
          .order('createdat', { ascending: false })
          .limit(40)
      : Promise.resolve({ data: [] }),
    admin
      ? admin.from('platformreviews').select('id', { count: 'exact', head: true })
      : Promise.resolve({ count: 0 }),
    admin
      ? admin
          .from('weathersnapshots')
          .select('tideextremes, syncedat')
          .order('syncedat', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const prevCached = globalForScanner.__dagatSystemScanCache;
  const prevCacheRecent = prevCached && prevCached.staleUntil > now ? prevCached.data : null;

  const beaches = beachesResult.status === 'fulfilled' ? beachesResult.value : [];
  const weather =
    (weatherResult.status === 'fulfilled' ? weatherResult.value : null) ??
    prevCacheRecent?.weather ??
    null;
  let tides =
    (tidesResult.status === 'fulfilled' ? tidesResult.value : null) ??
    prevCacheRecent?.tides ??
    null;

  const cottagesRows: RawCottageRow[] =
    cRes.status === 'fulfilled' && Array.isArray(cRes.value?.data) ? cRes.value.data : [];
  const facilitiesRows: RawFacilityRow[] =
    fRes.status === 'fulfilled' && Array.isArray(fRes.value?.data) ? fRes.value.data : [];
  const postsRows: RawPostRow[] =
    pRes.status === 'fulfilled' && Array.isArray(pRes.value?.data) ? pRes.value.data : [];
  const reviewsRows: RawReviewRow[] =
    rRes.status === 'fulfilled' && Array.isArray(rRes.value?.data) ? rRes.value.data : [];
  const platformReviewsCount =
    prRes.status === 'fulfilled' && typeof prRes.value?.count === 'number' ? prRes.value.count : 0;

  const nowDate = new Date();
  if (!tides && snapRes.status === 'fulfilled' && Array.isArray(snapRes.value?.data?.tideextremes)) {
    const snapExtremes = snapRes.value.data.tideextremes as TideExtreme[];
    if (hasCurrentOrUpcomingTides(snapExtremes, nowDate)) {
      tides = {
        extremes: snapExtremes,
        copyright: 'Dagat Ta Bai Tide Snapshot',
      };
    }
  }
  const enrichedBeaches: EnrichedSystemBeach[] = beaches.map((beach) => {
    const openStatusNow = getOpeningStatus(beach.openinghours, nowDate);
    const groups = formatOpeningHoursGroups(beach.openinghours);
    const formattedHours = groups.map((g) => `${g.days}: ${g.hours}`).join(' | ');

    const cottages: ScannedCottage[] = cottagesRows
      .filter((c) => c.beachid === beach.id)
      .map((c) => ({
        beachid: c.beachid,
        name: String(c.name || ''),
        description: String(c.description || ''),
        price: c.price != null ? `₱${c.price}` : null,
        capacity: c.capacitylabel || (c.capacity ? `${c.capacity} persons` : null),
      }));

    const facilities: ScannedFacility[] = facilitiesRows
      .filter((f) => f.beachid === beach.id)
      .map((f) => ({
        beachid: f.beachid,
        name: String(f.name || ''),
        category: String(f.category || 'amenity'),
        description: String(f.description || ''),
        price: f.pricelabel || (f.price != null ? `₱${f.price}` : null),
        ratesText: formatRatesArray(f.rates),
      }));

    const posts: ScannedPost[] = postsRows
      .filter((p) => p.beachid === beach.id && p.caption)
      .slice(0, 5)
      .map((p) => ({
        beachid: p.beachid,
        caption: String(p.caption || ''),
        createdat: String(p.createdat || ''),
      }));

    const beachReviews: ScannedReview[] = reviewsRows
      .filter((r) => r.beachid === beach.id)
      .map((r) => ({
        beachid: r.beachid,
        rating: Number(r.rating || 0),
        comment: String(r.comment || ''),
        createdat: String(r.createdat || ''),
      }));

    return {
      record: beach,
      key: mapBeachNameToKey(beach.name),
      openStatusNow,
      formattedHours,
      cottages,
      facilities,
      posts,
      reviews: beachReviews,
      reviewCount: beachReviews.length,
    };
  });

  const snapshot: SystemScanSnapshot = {
    beaches: enrichedBeaches,
    platformReviewsCount,
    weather,
    tides,
    scannedAt: now,
  };

  globalForScanner.__dagatSystemScanCache = {
    data: snapshot,
    freshUntil: now + SCAN_FRESH_TTL_MS,
    staleUntil: now + SCAN_STALE_TTL_MS,
  };

  return snapshot;
}

/**
 * Gathers live data from:
 * 1) The System (opening status calculator, platform features, system weather & tide services)
 * 2) The Database (beaches, cottages, facilities, beachposts, beachreviews, platformreviews, weathersnapshots)
 * Uses stale-while-revalidate caching so chat requests almost never block on DB or weather/tide latency.
 */
export async function scanLiveSystemSnapshot(): Promise<SystemScanSnapshot> {
  const now = Date.now();
  const cached = globalForScanner.__dagatSystemScanCache;

  if (cached && cached.freshUntil > now) {
    return cached.data;
  }

  // Stale-while-revalidate: serve cached data immediately while refreshing in background
  if (cached && cached.staleUntil > now) {
    if (!globalForScanner.__dagatSystemScanInFlight) {
      globalForScanner.__dagatSystemScanInFlight = fetchLiveSystemSnapshotFresh()
        .catch(() => cached.data)
        .finally(() => {
          globalForScanner.__dagatSystemScanInFlight = null;
        });
    }
    return cached.data;
  }

  if (globalForScanner.__dagatSystemScanInFlight) {
    return globalForScanner.__dagatSystemScanInFlight;
  }

  const refreshPromise = fetchLiveSystemSnapshotFresh().finally(() => {
    globalForScanner.__dagatSystemScanInFlight = null;
  });
  globalForScanner.__dagatSystemScanInFlight = refreshPromise;
  return refreshPromise;
}

/**
 * Ensures live weather or tide data is loaded when the user explicitly asks about weather or tides,
 * without adding latency to normal non-weather/non-tide conversations.
 */
export async function ensureLiveWeatherAndTides(
  snapshot: SystemScanSnapshot,
  opts: { needWeather: boolean; needTide: boolean }
): Promise<SystemScanSnapshot> {
  const fetchWeatherNeeded = opts.needWeather && !snapshot.weather;
  const fetchTidesNeeded = opts.needTide && !snapshot.tides;

  if (!fetchWeatherNeeded && !fetchTidesNeeded) {
    return snapshot;
  }

  const [weatherRes, tidesRes] = await Promise.allSettled([
    fetchWeatherNeeded
      ? Promise.race([
          fetchLiveWeather(BINONGKALAN_LATITUDE, BINONGKALAN_LONGITUDE),
          new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), ON_DEMAND_WEATHER_TIDE_TIMEOUT_MS)
          ),
        ])
      : Promise.resolve(snapshot.weather),
    fetchTidesNeeded
      ? Promise.race([
          fetchOpenWatersTides(BINONGKALAN_LATITUDE, BINONGKALAN_LONGITUDE),
          new Promise<null>((resolve) =>
            setTimeout(() => resolve(null), ON_DEMAND_WEATHER_TIDE_TIMEOUT_MS)
          ),
        ])
      : Promise.resolve(snapshot.tides),
  ]);

  const updatedWeather =
    weatherRes.status === 'fulfilled' && weatherRes.value ? weatherRes.value : snapshot.weather;
  const updatedTides =
    tidesRes.status === 'fulfilled' && tidesRes.value ? tidesRes.value : snapshot.tides;

  if (updatedWeather === snapshot.weather && updatedTides === snapshot.tides) {
    return snapshot;
  }

  const nextSnapshot: SystemScanSnapshot = {
    ...snapshot,
    weather: updatedWeather,
    tides: updatedTides,
  };

  if (globalForScanner.__dagatSystemScanCache) {
    globalForScanner.__dagatSystemScanCache = {
      ...globalForScanner.__dagatSystemScanCache,
      data: nextSnapshot,
    };
  }

  return nextSnapshot;
}

function formatLiveDateWeatherAndTidesBlock(snapshot: SystemScanSnapshot): string {
  const now = new Date();
  const todayKey = getManilaDateKey(now);
  const readableNow = now.toLocaleString('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const lines: string[] = [
    'LIVE DAGAT TA BAI SYSTEM INFORMATION:',
    `• Current Date & Time (Philippines / Asia/Manila): ${readableNow} (${todayKey})`,
  ];

  // Weather & exact 4-day forecast (matching /weather page)
  if (snapshot.weather) {
    const w = snapshot.weather;
    const windDir = getWindCompassDirection(w.windDirection);
    const wave = typeof w.waveHeight === 'number' ? `, Wave Height: ${w.waveHeight.toFixed(1)} m` : '';
    const swell = typeof w.swellHeight === 'number' ? `, Swell Height: ${w.swellHeight.toFixed(1)} m` : '';
    const uv = typeof w.uvIndex === 'number' ? `, UV Index: ${w.uvIndex.toFixed(1)}` : '';
    const heat = w.heatIndex
      ? `, Feels Like / Heat Index: ${w.heatIndex.heatIndexCelsius}°C (${w.heatIndex.category})`
      : '';
    const aqi = w.airQuality
      ? `, Air Quality: AQI ${w.airQuality.usAqi} (${getAirQualityLabel(w.airQuality.usAqi)})`
      : '';
    const sunrise = formatWeatherClockTime(w.sunrise);
    const sunset = formatWeatherClockTime(w.sunset);
    const sunTimes = sunrise && sunset ? `, Sunrise: ${sunrise}, Sunset: ${sunset}` : '';

    lines.push(
      `• Current Live Weather Today (${formatManilaReadableDate(todayKey)}, ${todayKey}) in Barangay Binongkalan, Catmon: ${w.temperature.toFixed(1)}°C (${w.conditionLabel})${heat}, Humidity: ${w.relativeHumidity}%, Wind: ${Math.round(w.windSpeed)} km/h ${windDir}${wave}${swell}${uv}${aqi}${sunTimes}`
    );

    const fourDayForecast = (w.dailyForecast || []).slice(0, 4);
    if (fourDayForecast.length > 0) {
      lines.push(
        `• System 4-Day Upcoming Forecast (ONLY these ${fourDayForecast.length} days after today are available in the system):`
      );
      for (const d of fourDayForecast) {
        const uvText = d.uvIndexMax != null ? `, Max UV: ${d.uvIndexMax.toFixed(0)}` : '';
        lines.push(
          `  - ${formatManilaReadableDate(d.date)} (${d.date}): ${d.conditionLabel}, Low ${Math.round(d.low)}°C to High ${Math.round(d.high)}°C, Rain chance: ${d.precipitationProbability ?? 0}%${uvText}`
        );
      }
      const firstForecast = fourDayForecast[0].date;
      const lastForecast = fourDayForecast[fourDayForecast.length - 1].date;
      lines.push(
        `• Weather Forecast Coverage Limit: ONLY today (${todayKey}) and the 4-day forecast (${firstForecast} to ${lastForecast}) exist in the system. NO weather forecast data exists in the system beyond ${formatManilaReadableDate(lastForecast)} (${lastForecast}).`
      );
    } else {
      lines.push(
        `• Weather Forecast Coverage Limit: ONLY today's current weather (${todayKey}) is currently available; the 4-day upcoming forecast is temporarily unavailable.`
      );
    }
  } else {
    lines.push(
      '• Current Live Weather & 4-Day Forecast: Temporarily unavailable from the weather service right now (do NOT invent or guess weather values).'
    );
  }

  // Live Tide Status & Schedule (matching TideCard on /weather page)
  if (snapshot.tides && snapshot.tides.extremes.length > 0) {
    const sorted = [...snapshot.tides.extremes].sort(
      (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()
    );
    const currentTide = calculateCurrentTide(sorted, now);
    const nextTide = sorted.find((e) => new Date(e.time).getTime() > now.getTime());

    if (currentTide) {
      const trendLabel =
        currentTide.status === 'Rising'
          ? 'Rising Tide (Gataob)'
          : currentTide.status === 'Falling'
            ? 'Falling Tide (Gahunas)'
            : currentTide.status === 'High Tide Peak'
              ? 'High Tide Peak (Taob)'
              : 'Low Tide Slack (Hunas)';
      const nextPart = nextTide
        ? ` | Next: ${nextTide.type === 'high' ? 'High Tide (Taob)' : 'Low Tide (Hunas)'} at ${formatTideTimeManila(nextTide.time)} (${nextTide.height.toFixed(1)} m)`
        : '';
      lines.push(
        `• Current Live Tide Status Right Now (Barangay Binongkalan, Catmon): ${trendLabel}, Estimated Tide Height: ${currentTide.currentHeight.toFixed(1)} m${nextPart}`
      );
    }

    // Group available tide extremes by Asia/Manila date
    const byDate = new Map<string, TideExtreme[]>();
    for (const extreme of sorted) {
      const d = new Date(extreme.time);
      if (!Number.isFinite(d.getTime())) continue;
      const dateKey = getManilaDateKey(d);
      const list = byDate.get(dateKey) ?? [];
      list.push(extreme);
      byDate.set(dateKey, list);
    }

    const coveredDates = Array.from(byDate.keys()).sort();
    if (coveredDates.length > 0) {
      lines.push('• System Tide Schedule (ONLY these dates are available in the system):');
      for (const dateKey of coveredDates) {
        const dayExtremes = byDate.get(dateKey) || [];
        const items = dayExtremes
          .map(
            (t) =>
              `${t.type === 'high' ? 'High Tide' : 'Low Tide'} at ${formatTideTimeManila(t.time)} (${t.height.toFixed(1)} m)`
          )
          .join(', ');
        lines.push(`  - ${formatManilaReadableDate(dateKey)} (${dateKey}): ${items}`);
      }
      const firstTideDate = coveredDates[0];
      const lastTideDate = coveredDates[coveredDates.length - 1];
      lines.push(
        `• Tide Coverage Limit: ONLY the tide schedule from ${formatManilaReadableDate(firstTideDate)} (${firstTideDate}) to ${formatManilaReadableDate(lastTideDate)} (${lastTideDate}) exists in the system. NO tide data exists in the system beyond ${formatManilaReadableDate(lastTideDate)} (${lastTideDate}).`
      );
    }
  } else {
    lines.push(
      '• Live Tide Status & Schedule: Temporarily unavailable from the tide service right now (do NOT invent or guess tide status or times).'
    );
  }

  return lines.join('\n');
}

/**
 * Formats the live System & Beach information into a clean context string so Gemini AI can formulate a clear, easy-to-understand answer.
 */
export function formatSystemScanForAiPrompt(
  snapshot: SystemScanSnapshot,
  userLocation?: { lat: number; lng: number } | null
): string {
  const liveHeader = formatLiveDateWeatherAndTidesBlock(snapshot);

  if (
    !userLocation &&
    globalForScanner.__dagatFormattedBeachesPromptCache &&
    globalForScanner.__dagatFormattedBeachesPromptCache.scannedAt === snapshot.scannedAt
  ) {
    return `${liveHeader}\n${globalForScanner.__dagatFormattedBeachesPromptCache.text}`;
  }

  const lines: string[] = [];

  for (const item of snapshot.beaches) {
    const b = item.record;
    const coords = getValidBeachCoordinates(b.latitude, b.longitude);
    const dist =
      userLocation && coords
        ? ` | Distance from user: ${haversineDistanceKm(userLocation.lat, userLocation.lng, coords.latitude, coords.longitude)} km`
        : '';
    const statusText = item.openStatusNow.label
      ? `${item.openStatusNow.label}${item.openStatusNow.detail ? ` (${item.openStatusNow.detail})` : ''}`
      : 'See hours';

    lines.push(`\n[BEACH PROFILE: ${b.name}] (Slug: /beaches/${b.slug}${dist})`);
    lines.push(`  - Real-Time Status Right Now: ${statusText}`);
    lines.push(`  - Operating Hours: ${item.formattedHours}`);
    if (b.description) lines.push(`  - Description: ${b.description}`);
    if (b.entrancefee) lines.push(`  - Entrance Fee: ${b.entrancefee}`);
    if (b.cottagefee) lines.push(`  - Cottage Fee Summary: ${b.cottagefee}`);
    if (b.averagerating > 0 || item.reviewCount > 0) {
      lines.push(`  - Rating & Reviews: ${b.averagerating.toFixed(1)} / 5.0 stars (${item.reviewCount} reviews)`);
    }
    if (b.peakdays || b.peakhours || b.bestvisitingtime) {
      lines.push(
        `  - Crowd / Visiting Info: Peak Days=${b.peakdays || 'N/A'}, Peak Hours=${b.peakhours || 'N/A'}, Best Time=${b.bestvisitingtime || 'N/A'}`
      );
    }
    if (b.rules) lines.push(`  - Beach Rules: ${b.rules}`);
    if (b.contactphone || b.contactemail || b.facebookurl || b.instagramurl) {
      lines.push(
        `  - Contacts & Socials: Phone=${b.contactphone || 'N/A'}, Email=${b.contactemail || 'N/A'}, FB=${b.facebookurl || 'N/A'}, IG=${b.instagramurl || 'N/A'}`
      );
    }
    lines.push(`  - 360 Virtual Tour Available: ${b.virtualtoururl ? 'Yes (available on beach page)' : 'No'}`);
    if (b.activities.length > 0) lines.push(`  - Activities: ${b.activities.join(', ')}`);
    if (b.amenities.length > 0) lines.push(`  - Amenities: ${b.amenities.join(', ')}`);
    if (item.cottages.length > 0) {
      lines.push(
        `  - Listed Cottages: ${item.cottages
          .map((c) => `${c.name}${c.price ? ` (${c.price})` : ''}${c.capacity ? ` [${c.capacity}]` : ''}${c.description ? ` - ${c.description}` : ''}`)
          .join('; ')}`
      );
    }
    if (item.facilities.length > 0) {
      lines.push(
        `  - Listed Facilities/Rentals: ${item.facilities
          .map((f) => `${f.name} (${f.category})${f.price ? `: ${f.price}` : ''}${f.ratesText ? ` [${f.ratesText}]` : ''}${f.description ? ` - ${f.description}` : ''}`)
          .join('; ')}`
      );
    }
    if (item.posts.length > 0) {
      lines.push(`  - Latest Updates/Posts: ${item.posts.map((p) => `"${p.caption}"`).join(' | ')}`);
    }
    if (item.reviews.length > 0) {
      lines.push(
        `  - Recent Visitor Reviews: ${item.reviews
          .slice(0, 3)
          .map((r) => `(${r.rating}★) "${r.comment}"`)
          .join(' | ')}`
      );
    }
  }

  lines.push('\nDAGAT TA BAI SYSTEM WEBSITE PAGES, FEATURES & TEAM:');
  lines.push('  - What Dagat Ta Bai Is: A free coastal beach mapping, navigation, and travel guide web system for Barangay Binongkalan, Catmon, Cebu.');
  lines.push('  - Free Public Platform: Dagat Ta Bai is 100% free for beachgoers with no hidden fees, paywalls, or booking markups.');
  lines.push('  - Direct Contact (No Middleman): Visitors view verified rates, 360° virtual tours, live weather/tides, and GPS routes, then call/text resort caretakers directly.');
  lines.push('  - [Beaches Directory](/beaches): Shows verified entrance fees, cottage & room rates, operating hours, real-time Open/Closed status, amenities, activities, photos, 360° virtual tours, visitor reviews & star ratings, peak hours, beach rules, and resort contact numbers/Facebook.');
  lines.push('  - [Interactive Map](/map): Features GPS-verified beach pins along Barangay Binongkalan, Catmon, plus a route planner for Car, Motorcycle, Commute, and Walking with distance and estimated travel time.');
  lines.push('  - [Weather & Live Tides](/weather): Displays live Binongkalan temperature, heat index, wind speed, humidity, UV index, air quality, wave height, 4-day weather forecast, sunrise/sunset, moon phase, beach activity feasibility, coastal reminders, and live High Tide (taob) / Low Tide (hunas) status and schedule.');
  lines.push('  - User Accounts & Reviews ([Login](/login), [Register](/register), [Profile](/profile)): Visitors can sign up or log in (with email or Google) to save AI chat history, post star ratings and reviews on beaches, and manage their profile.');
  lines.push('  - [Beach Owner Registration](/apply) & [Owner Requirements](/owner-requirements): Resort owners/caretakers in Binongkalan can apply by submitting personal & resort details, a valid LGU Catmon Mayor/Business Permit, Proof of Ownership or Notarized Lease Contract, and live selfie KYC verification (reviewed in 1–3 business days). Approved owners get an Owner Portal to manage their beach info, cottages, facilities, posts, and reviews.');
  lines.push('  - Help, Contact & Feedback ([FAQ](/faq), [Contact](/contact), [Feedback](/feedback)): Visitors can read FAQs, report inaccurate rates or closed roads via the Contact page (or email dagattabai@gmail.com), or submit platform feedback.');
  lines.push('  - Policies ([Community Guidelines](/community-guidelines), [Privacy Policy](/privacy), [Terms of Service](/terms)): Covers review community guidelines, data privacy & data deletion requests, and terms of service.');
  lines.push('  - [Development Team](/about): Built by the Dagat Ta Bai team: Karel C. Bugwac, Ana Marie Q. Calo, Charisse V. Garbo, Patrick James D. Leswe, Julie Mae G. Matugas, Kimberly Claire M. Parot, Jessica C. Raganas, Jamaica Sulla, and Nathaniel James P. Tiro.');
  lines.push(`  - Total Platform Reviews: ${snapshot.platformReviewsCount}`);

  const beachesAndPages = lines.join('\n');
  if (!userLocation) {
    globalForScanner.__dagatFormattedBeachesPromptCache = {
      scannedAt: snapshot.scannedAt,
      text: beachesAndPages,
    };
  }
  return `${liveHeader}\n${beachesAndPages}`;
}

/**
 * Checks if the user's question can be answered directly from the live System & Database records
 * when the AI endpoint is offline.
 */
export function scanSystemForDirectAnswer(
  userQuery: string,
  snapshot: SystemScanSnapshot,
  conversationHistory: { role: 'user' | 'assistant'; text: string }[] = []
): string | null {
  const q = userQuery.trim();
  const lower = q.toLowerCase();
  const lang = detectLanguage(q);
  const isCeb = lang === 'ceb';

  // Resolve target beach from query or recent conversation history
  let targetKeys = detectBeachesInText(q);
  if (targetKeys.length === 0 && conversationHistory.length > 0) {
    for (let i = conversationHistory.length - 1; i >= 0; i--) {
      const found = detectBeachesInText(conversationHistory[i].text);
      if (found.length === 1) {
        targetKeys = found;
        break;
      }
      if (conversationHistory[i].role === 'assistant' && found.length > 1) {
        const firstPara = detectBeachesInText(conversationHistory[i].text.split(/\n\s*\n/)[0] || '');
        if (firstPara.length === 1) {
          targetKeys = firstPara;
          break;
        }
      }
    }
  }

  const targetBeaches =
    targetKeys.length > 0
      ? snapshot.beaches.filter((b) => b.key && targetKeys.includes(b.key))
      : snapshot.beaches;

  // 1. LIVE "OPEN RIGHT NOW" / "ABLI BA KARON"
  if (
    /\b(open\s+right\s+now|open\s+now|open\s+today|still\s+open|currently\s+open|is\s+it\s+open\s+now|which\s+beaches?\s+are\s+open\s+now|abli\s+(ba\s+)?karon|abre\s+(ba\s+)?karon|sirado\s+(ba\s+)?karon|abli\s+pa\s+ba)\b/i.test(
      lower
    )
  ) {
    if (targetBeaches.length > 0) {
      const lines = targetBeaches.map((b) => {
        const st = b.openStatusNow.label || 'Check schedule';
        const detail = b.openStatusNow.detail ? ` (${b.openStatusNow.detail})` : '';
        return `• **${b.record.name}:** **${st}**${detail} — Schedule: ${b.formattedHours}`;
      });
      return isCeb
        ? `Mao kini ang real-time status sa pag-abli karon:\n\n${lines.join('\n')}`
        : `Here is the current operating status right now:\n\n${lines.join('\n')}`;
    }
  }

  // 2. LIVE TIDE STATUS & SCHEDULE
  if (/\b(taob|hunas|gataob|gahunas|tide|tides|high\s*tide|low\s*tide|water\s*level)\b/i.test(lower)) {
    const isTl = lang === 'tl';
    const asksBeyondTideWindow =
      /\b(next\s+week|next\s+month|next\s+year|sunod\s+(semana|buwan)|susunod\s+na\s+(linggo|buwan)|in\s+([3-9]|[1-9]\d+)\s+days|([3-9]|[1-9]\d+)\s+days\s+(from\s+now|forecast)|lapas|lampas)\b/i.test(
        lower
      );

    if (!snapshot.tides || snapshot.tides.extremes.length === 0) {
      if (isCeb) {
        return `Pasensya na, dili pa ma-load karon ang live tide status sa system. Pwede nimo i-check balik ang [Weather & Tides](/weather) page taod-taod para sa pinakabag-ong taob ug hunas schedule.`;
      }
      if (isTl) {
        return `Pasensya na, hindi pa ma-load ngayon ang live tide status sa system. Maaari mong i-check ulit ang [Weather & Tides](/weather) page maya-maya para sa pinakabagong high tide at low tide schedule.`;
      }
      return `Sorry, live tide readings are temporarily unavailable in the system right now. Please check the [Weather & Tides](/weather) page again shortly for the latest schedule.`;
    }

    const now = new Date();
    const sorted = [...snapshot.tides.extremes].sort(
      (a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()
    );
    const coveredDates = Array.from(
      new Set(
        sorted
          .map((e) => new Date(e.time))
          .filter((d) => Number.isFinite(d.getTime()))
          .map((d) => getManilaDateKey(d))
      )
    ).sort();
    const lastCoveredLabel = coveredDates.length
      ? formatManilaReadableDate(coveredDates[coveredDates.length - 1])
      : 'today';

    if (asksBeyondTideWindow) {
      if (isCeb) {
        return `Pasensya na, kutob ra sa **${lastCoveredLabel}** ang available nga tide schedule sa Dagat Ta Bai system karon, mao nga wala pay tide status para sa mas layo nga petsa. Balik lang sa [Weather & Tides](/weather) kung hapit na imong adlaw sa pag-adto!`;
      }
      if (isTl) {
        return `Pasensya na, hanggang **${lastCoveredLabel}** lang ang available na tide schedule sa Dagat Ta Bai system ngayon, kaya wala pang tide status para sa mas malayong petsa. Balik ka lang sa [Weather & Tides](/weather) kapag malapit na ang trip mo!`;
      }
      return `Sorry, the Dagat Ta Bai system currently only has tide schedules up to **${lastCoveredLabel}**, so tide status beyond that date isn't available yet. Please check [Weather & Tides](/weather) again closer to your trip date!`;
    }

    const currentTide = calculateCurrentTide(sorted, now);
    const nextTide = sorted.find((e) => new Date(e.time).getTime() > now.getTime());
    const statusLine = currentTide
      ? isCeb
        ? `• **Kahimtang Karon:** **${currentTide.status === 'Rising' ? 'Gataob (Rising Tide)' : currentTide.status === 'Falling' ? 'Gahunas (Falling Tide)' : currentTide.status}** (~${currentTide.currentHeight.toFixed(1)} m)${nextTide ? ` — Sunod: **${nextTide.type === 'high' ? 'Taob (High Tide)' : 'Hunas (Low Tide)'}** sa **${formatTideTimeManila(nextTide.time)}** (${nextTide.height.toFixed(1)} m)` : ''}`
        : isTl
          ? `• **Status Ngayon:** **${currentTide.status === 'Rising' ? 'Rising Tide (Papataas / Taob)' : currentTide.status === 'Falling' ? 'Falling Tide (Papababa / Hunas)' : currentTide.status}** (~${currentTide.currentHeight.toFixed(1)} m)${nextTide ? ` — Susunod: **${nextTide.type === 'high' ? 'High Tide' : 'Low Tide'}** ng **${formatTideTimeManila(nextTide.time)}** (${nextTide.height.toFixed(1)} m)` : ''}`
          : `• **Right Now:** **${currentTide.status === 'Rising' ? 'Rising Tide' : currentTide.status === 'Falling' ? 'Falling Tide' : currentTide.status}** (~${currentTide.currentHeight.toFixed(1)} m)${nextTide ? ` — Next: **${nextTide.type === 'high' ? 'High Tide' : 'Low Tide'}** at **${formatTideTimeManila(nextTide.time)}** (${nextTide.height.toFixed(1)} m)` : ''}`
      : '';

    const todayKey = getManilaDateKey(now);
    const todayExtremes = sorted.filter((t) => getManilaDateKey(new Date(t.time)) === todayKey);
    const displayExtremes = todayExtremes.length > 0 ? todayExtremes : sorted.slice(0, 4);
    const tideLines = displayExtremes.map((t) => {
      const label =
        t.type === 'high'
          ? isCeb
            ? '**Taob (High Tide)**'
            : '**High Tide**'
          : isCeb
          ? '**Hunas (Low Tide)**'
          : '**Low Tide**';
      return `• ${label}: **${formatTideTimeManila(t.time)}** (${t.height.toFixed(1)} m)`;
    });

    const body = statusLine ? `${statusLine}\n${tideLines.join('\n')}` : tideLines.join('\n');
    if (isCeb) {
      return `Mao ni ang **live tide status ug schedule** sa **Barangay Binongkalan, Catmon** karon:\n\n${body}\n\n💡 **Timan-i:** Ang **Lite Bay Resort** ug **Majestique View Resort** dili mohunas ug pamaayo bisan low tide, samtang ang **Rañola Beach** ug **Hinagdan Beach** klaro ang paghunas. Pwede sad nimo i-check ang [Weather & Tides](/weather).`;
    }
    if (isTl) {
      return `Ito ang **live tide status at schedule** sa **Barangay Binongkalan, Catmon** ngayon:\n\n${body}\n\n💡 **Paalala:** Malalim pa rin sa **Lite Bay Resort** at **Majestique View Resort** kahit low tide, habang malinaw ang pagbaba ng tubig sa **Rañola Beach** at **Hinagdan Beach**. Maaari mo ring tingnan ang [Weather & Tides](/weather).`;
    }
    return `Here is the **live tide status and schedule** in **Barangay Binongkalan, Catmon**:\n\n${body}\n\n💡 **Note:** **Lite Bay Resort** and **Majestique View Resort** stay relatively deep even during low tide, whereas **Rañola Beach** and **Hinagdan Beach** have noticeably exposed shorelines at low tide. You can also view [Weather & Tides](/weather).`;
  }

  // 3. RATINGS & VISITOR REVIEWS
  if (
    /\b(rating|ratings|rated|highest\s+rated|top\s+rated|stars|star\s+rating|review|reviews|feedback|unsay\s+review|pila\s+ang\s+rating|unsay\s+rating|komento)\b/i.test(
      lower
    )
  ) {
    if (snapshot.beaches.length > 0) {
      const sorted = [...targetBeaches].sort((a, b) => b.record.averagerating - a.record.averagerating);
      const lines = sorted.map((b) => {
        const ratingStr =
          b.record.averagerating > 0
            ? `**${b.record.averagerating.toFixed(1)} / 5.0 ★** (${b.reviewCount} ${b.reviewCount === 1 ? 'review' : 'reviews'})`
            : isCeb
            ? 'Wala pay rating'
            : 'No ratings yet';
        const sampleReview =
          b.reviews.length > 0 && b.reviews[0].comment
            ? `\n  - Latest review: *"${b.reviews[0].comment}"* (${b.reviews[0].rating}★)`
            : '';
        return `• **${b.record.name}:** ${ratingStr}${sampleReview}`;
      });
      return isCeb
        ? `Mao ni ang **live ratings ug reviews** sa Dagat Ta Bai:\n\n${lines.join('\n')}\n\nPwede ka mobasa ug mo-post og review diretso sa beach page!`
        : `Here are the **live ratings and visitor reviews** on Dagat Ta Bai:\n\n${lines.join('\n')}\n\nYou can also read and post reviews directly on each beach's page!`;
    }
  }

  // 4. 360° VIRTUAL TOUR
  if (/\b(virtual\s+tour|360|360\s*view|360\s*degree|panorama|street\s*view)\b/i.test(lower)) {
    const withTour = snapshot.beaches.filter((b) => Boolean(b.record.virtualtoururl));
    if (withTour.length > 0) {
      const names = withTour.map((b) => `**${b.record.name}**`).join(', ');
      return isCeb
        ? `Oo! Diri sa Dagat Ta Bai, naay **360° Interactive Virtual Tour** para sa: ${names}. Pwede nimo ni ablihan sa ilang beach profile page o sa [Interactive Map](/map) aron makita ang palibot sa beach sa dili pa ka moadto!`
        : `Yes! On Dagat Ta Bai, **360° Interactive Virtual Tours** are available for: ${names}. You can view the 360° tour directly on each beach's profile page or through the [Interactive Map](/map) to explore the resort before visiting!`;
    }
  }

  // 5. PEAK HOURS / CROWD / BEST TIME TO VISIT
  if (
    /\b(peak\s+hour|peak\s+hours|peak\s+day|peak\s+days|best\s+time\s+to\s+(visit|go|swim)|crowded|busy\s+hours|daghan\s+tawo|daghang\s+tawo|kanus-a\s+nindot\s+iadto|kanus-a\s+mingaw)\b/i.test(
      lower
    )
  ) {
    const lines = targetBeaches
      .map((b) => {
        const parts: string[] = [];
        if (b.record.peakdays) parts.push(`Peak Days: **${b.record.peakdays}**`);
        if (b.record.peakhours) parts.push(`Peak Hours: **${b.record.peakhours}**`);
        if (b.record.bestvisitingtime) parts.push(`Best Time to Visit: **${b.record.bestvisitingtime}**`);
        if (parts.length === 0) return null;
        return `• **${b.record.name}:** ${parts.join(' · ')}`;
      })
      .filter(Boolean);

    if (lines.length > 0) {
      return isCeb
        ? `Mao ni ang **peak days/hours ug best time para mobisita**:\n\n${lines.join('\n')}`
        : `Here are the **peak days/hours and best visiting times**:\n\n${lines.join('\n')}`;
    }
    return isCeb
      ? `Sa Barangay Binongkalan, kasagaran daghan tawo ig **Sabado, Dominggo (weekends), ug holidays** gikan **9:00 AM hangtod 3:00 PM**. Kung gusto ka og mas mingaw ug dili pa init, mas nindot moadto ig **weekdays** o sayo sa buntag (**6:00 AM – 8:00 AM**).`
      : `In Barangay Binongkalan, the beaches are typically busiest on **weekends (Saturdays and Sundays) and holidays** between **9:00 AM and 3:00 PM**. For a quieter experience and cooler sun, the best time to visit is on **weekdays** or early in the morning (**6:00 AM – 8:00 AM**).`;
  }

  // 6. BEACH RULES & POLICIES
  if (/\b(rule|rules|policy|policies|regulations|bawal|gidili|balaod|guidelines\s+at)\b/i.test(lower)) {
    const lines = targetBeaches
      .map((b) => (b.record.rules ? `• **${b.record.name}:** ${b.record.rules}` : null))
      .filter(Boolean);
    if (lines.length > 0) {
      return isCeb
        ? `Mao ni ang **beach rules ug guidelines** sa mga beach sa Dagat Ta Bai:\n\n${lines.join('\n')}`
        : `Here are the **beach rules and guidelines** listed on Dagat Ta Bai:\n\n${lines.join('\n')}`;
    }
  }

  // 7. RECENT POSTS / ANNOUNCEMENTS
  if (/\b(post|posts|announcement|announcements|latest\s+update|updates\s+from|news\s+from|bag-ong\s+post)\b/i.test(lower)) {
    const allPosts = targetBeaches.flatMap((b) =>
      b.posts.map((p) => `• **${b.record.name}:** "${p.caption}"`)
    );
    if (allPosts.length > 0) {
      return isCeb
        ? `Mao kini ang pinakabag-ong **posts ug updates** gikan sa mga beach:\n\n${allPosts.slice(0, 6).join('\n')}`
        : `Here are the latest **published posts and updates** from the beaches:\n\n${allPosts.slice(0, 6).join('\n')}`;
    }
  }

  // 8. LIVE WEATHER & 4-DAY FORECAST
  if (
    /\b(weather\s+now|current\s+weather|weather\s+today|weather|temperature|forecast|rain\s+today|rain|wind\s+speed|uv\s+index|heat\s+index|panahon\s+karon|panahon|ulan|uwan|init\s+ba)\b/i.test(
      lower
    )
  ) {
    const isTl = lang === 'tl';
    if (!snapshot.weather) {
      if (isCeb) {
        return `Pasensya na, dili pa ma-load karon ang live weather sa system. Pwede nimo i-check balik ang [Weather & Tides](/weather) page taod-taod.`;
      }
      if (isTl) {
        return `Pasensya na, hindi pa ma-load ngayon ang live weather sa system. Maaari mong i-check ulit ang [Weather & Tides](/weather) page maya-maya.`;
      }
      return `Sorry, live weather data is temporarily unavailable in the system right now. Please check the [Weather & Tides](/weather) page again shortly.`;
    }

    const w = snapshot.weather;
    const fourDays = (w.dailyForecast || []).slice(0, 4);
    const lastForecastLabel = fourDays.length
      ? formatManilaReadableDate(fourDays[fourDays.length - 1].date)
      : 'today';
    const asksBeyondFourDays =
      /\b(next\s+week|next\s+month|next\s+year|sunod\s+(semana|buwan)|susunod\s+na\s+(linggo|buwan)|in\s+([5-9]|[1-9]\d+)\s+days|([5-9]|[1-9]\d+)\s*[-]?\s*days?\s*(forecast|from\s+now|later)?|lapas\s+(sa\s+)?4|lampas\s+(sa\s+)?4)\b/i.test(
        lower
      );

    if (asksBeyondFourDays) {
      if (isCeb) {
        return `Pasensya na, ang weather forecast sa Dagat Ta Bai system kay **today ug 4-day forecast** ra (kutob **${lastForecastLabel}**), mao nga wala pay forecast para sa lapas ana nga petsa. Pwede ka mobalik sa [Weather & Tides](/weather) kung hapit na imong plano nga adlaw!`;
      }
      if (isTl) {
        return `Pasensya na, ang weather forecast sa Dagat Ta Bai system ay **ngayon at 4-day forecast** lang (hanggang **${lastForecastLabel}**), kaya wala pang forecast para sa lampas doon. Balik ka lang sa [Weather & Tides](/weather) kapag malapit na ang petsa ng punta mo!`;
      }
      return `Sorry, the Dagat Ta Bai system currently only provides today's weather plus a **4-day forecast** (up to **${lastForecastLabel}**), so forecasts beyond those 4 days aren't available yet. Please check [Weather & Tides](/weather) again closer to your planned date!`;
    }

    const wave = typeof w.waveHeight === 'number' ? `\n• **Wave Height:** **${w.waveHeight.toFixed(1)} m**` : '';
    const uv = typeof w.uvIndex === 'number' ? `\n• **UV Index:** **${w.uvIndex.toFixed(1)}**` : '';
    const heat = w.heatIndex ? `\n• **Heat Index:** **${w.heatIndex.heatIndexCelsius}°C (${w.heatIndex.category})**` : '';
    const forecastLines =
      fourDays.length > 0
        ? `\n\n**4-Day Forecast:**\n` +
          fourDays
            .map(
              (d) =>
                `• **${formatManilaReadableDate(d.date)}:** ${d.conditionLabel} (${Math.round(d.low)}°C–${Math.round(d.high)}°C, Rain chance: ${d.precipitationProbability ?? 0}%)`
            )
            .join('\n')
        : '';
    if (isCeb) {
      return `Mao ni ang **Live Weather Status sa Barangay Binongkalan, Catmon** karon:\n• **Temperatura:** **${w.temperature.toFixed(1)}°C (${w.conditionLabel})**\n• **Hangin (Wind Speed):** **${Math.round(w.windSpeed)} km/h ${getWindCompassDirection(w.windDirection)}**\n• **Humidity:** **${w.relativeHumidity}%**${wave}${uv}${heat}${forecastLines}\n\nPwede sad nimo i-check ang full details sa [Weather & Tides](/weather).`;
    }
    if (isTl) {
      return `Ito ang **Live Weather Status sa Barangay Binongkalan, Catmon** ngayon:\n• **Temperatura:** **${w.temperature.toFixed(1)}°C (${w.conditionLabel})**\n• **Hangin (Wind Speed):** **${Math.round(w.windSpeed)} km/h ${getWindCompassDirection(w.windDirection)}**\n• **Humidity:** **${w.relativeHumidity}%**${wave}${uv}${heat}${forecastLines}\n\nMaaari mo ring tingnan ang kumpletong detalye sa [Weather & Tides](/weather).`;
    }
    return `Here is the **Live Weather Status in Barangay Binongkalan, Catmon** right now:\n• **Temperature:** **${w.temperature.toFixed(1)}°C (${w.conditionLabel})**\n• **Wind Speed:** **${Math.round(w.windSpeed)} km/h ${getWindCompassDirection(w.windDirection)}**\n• **Humidity:** **${w.relativeHumidity}%**${wave}${uv}${heat}${forecastLines}\n\nYou can also view the full details on [Weather & Tides](/weather).`;
  }

  // 9. SYSTEM WEBSITE PAGES, FEATURES, ACCOUNT, MAP, CONTACT, TEAM & OWNER APPLICATION
  if (
    /\b(apply\s+as\s+(an?\s+)?owner|register\s+(a\s+|my\s+)?(beach|resort)|beach\s+owner\s+application|kyc|business\s+permit|owner\s+requirements|is\s+dagat\s+ta\s+bai\s+free|unsaon\s+pag\s*apply\s+sa\s+owner|unsaon\s+pag\s*rehistro\s+og\s+beach)\b/i.test(
      lower
    )
  ) {
    if (isCeb) {
      return `Sa **Dagat Ta Bai**:\n• **Libre para sa tanan:** 100% libre gamiton ang Dagat Ta Bai para sa mga beachgoers.\n• **Apply as Beach Owner:** Ang mga owner o caretaker sa beach sa Binongkalan pwede mo-apply sa [Apply page](/apply) — i-submit lang ang resort details, **Mayor's / Business Permit (LGU Catmon)**, **Proof of Ownership o Lease Contract**, ug **live selfie KYC verification** (i-review sulod sa 1–3 ka adlaw).`;
    }
    return `In our **Dagat Ta Bai** system:\n• **100% Free for Visitors:** Dagat Ta Bai is completely free to use with no hidden fees or booking markups.\n• **Beach Owner Registration:** Resort owners and caretakers in Barangay Binongkalan can register via the [Apply page](/apply) by submitting establishment details, a valid **LGU Catmon Business Permit**, **Proof of Ownership or Lease Contract**, and completing the **live selfie KYC verification** (reviewed within 1–3 business days).`;
  }

  if (
    /\b(website|system|dagat\s*ta\s*bai|platform|app|feature|features|map\s+page|interactive\s+map|how\s+to\s+use|about\s+this|who\s+(made|built|created)\s+this|team|developers|contact\s+(support|us|admin)|email|feedback|privacy|terms|community\s+guidelines|login|sign\s+in|register|create\s+account|account|profile|book\s+online|online\s+booking|pay\s+online)\b/i.test(
      lower
    )
  ) {
    if (/\b(who\s+(made|built|created)|team|developers|about)\b/i.test(lower)) {
      return isCeb
        ? `Ang **Dagat Ta Bai** usa ka libre nga beach mapping ug travel guide website para sa **Barangay Binongkalan, Catmon, Cebu**. Gihimo kini sa team nila ni **Karel C. Bugwac, Ana Marie Q. Calo, Charisse V. Garbo, Patrick James D. Leswe, Julie Mae G. Matugas, Kimberly Claire M. Parot, Jessica C. Raganas, Jamaica Sulla, ug Nathaniel James P. Tiro**. Makita sab nimo ang dugang detalye sa [About page](/about).`
        : `**Dagat Ta Bai** is a free coastal beach mapping and travel guide website for **Barangay Binongkalan, Catmon, Cebu**. It was developed by **Karel C. Bugwac, Ana Marie Q. Calo, Charisse V. Garbo, Patrick James D. Leswe, Julie Mae G. Matugas, Kimberly Claire M. Parot, Jessica C. Raganas, Jamaica Sulla, and Nathaniel James P. Tiro**. You can learn more on our [About page](/about).`;
    }
    if (/\b(book\s+online|online\s+booking|pay\s+online)\b/i.test(lower)) {
      return isCeb
        ? `Ang **Dagat Ta Bai** usa ka informational ug navigational guide website—walay online booking o online payment sa website. Among gipakita ang verified rates ug contact numbers sa matag beach aron makatawag o maka-text ka diretso sa resort caretaker.`
        : `**Dagat Ta Bai** operates as a free informational and navigational guide rather than an online booking middleman, so payments and reservations are not processed on the website. Instead, we provide verified rates and contact numbers so you can contact the resort caretakers directly.`;
    }
    if (/\b(contact\s+(support|us|admin)|email|feedback|report)\b/i.test(lower)) {
      return isCeb
        ? `Pwede ka mokontak sa among team pinaagi sa [Contact page](/contact) o mag-email sa **dagattabai@gmail.com** aron mo-report og sayop nga presyo, sirado nga dalan, o laing concern. Pwede sab ka mohatag og platform feedback sa [Feedback page](/feedback).`
        : `You can reach our team anytime through the [Contact page](/contact) or by emailing **dagattabai@gmail.com** to report inaccurate rates, closed roads, or other concerns. You can also share suggestions on our [Feedback page](/feedback).`;
    }
    if (/\b(login|sign\s+in|register|create\s+account|account|profile)\b/i.test(lower)) {
      return isCeb
        ? `Pwede ka mag-create og account sa [Register page](/register) o mo-sign in sa [Login page](/login) gamit ang email o Google. Kung naka-login ka, ma-save ang imong **AI chat history** ug makabutang ka og **star ratings ug reviews** sa mga beach!`
        : `You can create an account on the [Register page](/register) or sign in on the [Login page](/login) using your email or Google. Signing in lets you save your **AI chat history** and post **star ratings and reviews** for the beaches!`;
    }
    return isCeb
      ? `Ang **Dagat Ta Bai** usa ka libre nga website para sa pagsuroy sa **4 ka verified beaches sa Barangay Binongkalan, Catmon, Cebu**. Mao ni ang mga feature sa system:\n• **[Beaches Directory](/beaches):** Presyo sa entrance, cottages, kwarto, oras sa pag-abli, 360° virtual tours, ug reviews.\n• **[Interactive Map](/map):** GPS beach pins ug route planner (car, motor, commute, o walking).\n• **[Weather & Tides](/weather):** Live weather, 4-day forecast, ug live status/schedule sa taob ug hunas.\n• **[Beach Owner Application](/apply):** Pagparehistro sa mga tag-iya og beach resort.\n• **Bai AI Guide:** Chat assistant para sa beaches, weather, tides, commute, ug website.`
      : `**Dagat Ta Bai** is a 100% free coastal beach mapping and travel guide website for **Barangay Binongkalan, Catmon, Cebu**. Here is what you can do on the system:\n• **[Beaches Directory](/beaches):** Browse verified entrance fees, cottage & room rates, real-time open/closed status, 360° virtual tours, and visitor reviews.\n• **[Interactive Map](/map):** View GPS-verified beach pins and plan routes by car, motorcycle, commute, or walking.\n• **[Weather & Tides](/weather):** Check live weather, wave height, 4-day forecast, and live high/low tide status and schedules.\n• **User Accounts ([Login](/login) & [Register](/register)):** Sign in to save AI chat history and post beach reviews.\n• **[Beach Owner Application](/apply):** Resort owners can apply to list and manage their beach.`;
  }

  // 10. DYNAMIC FULL-TEXT MATCH ACROSS DATABASE DESCRIPTIONS, COTTAGES, FACILITIES & AMENITIES
  const stopWords = new Set([
    'what', 'which', 'where', 'when', 'who', 'whom', 'whose', 'why', 'how',
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
    'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should',
    'may', 'might', 'must', 'the', 'a', 'an', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'about', 'into', 'through', 'during', 'before',
    'after', 'above', 'below', 'between', 'under', 'again', 'further', 'then',
    'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few', 'more',
    'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only', 'own', 'same',
    'so', 'than', 'too', 'very', 'tell', 'me', 'you', 'your', 'please', 'bai',
    'beach', 'beaches', 'resort', 'resorts', 'binongkalan', 'catmon', 'cebu',
    'ranola', 'rañola', 'raniola', 'lite', 'bay', 'litebay', 'majestique', 'majestic', 'hinagdan',
    'unsa', 'unsay', 'asa', 'asay', 'naa', 'naay', 'wala', 'walay', 'ang', 'sa', 'mga', 'ba', 'ni', 'na', 'nga', 'ug', 'og', 'ka', 'ko',
  ]);

  const queryKeywords = lower
    .replace(/[^\w\sñ]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));

  if (queryKeywords.length > 0) {
    const matchedSnippets: string[] = [];

    for (const b of targetBeaches) {
      const beachSnippets: string[] = [];

      // Check cottages in DB
      for (const c of b.cottages) {
        const hay = `${c.name} ${c.description} ${c.capacity || ''}`.toLowerCase();
        if (queryKeywords.some((kw) => hay.includes(kw))) {
          beachSnippets.push(
            `Cottage: **${c.name}**${c.price ? ` (${c.price})` : ''}${c.capacity ? ` — Capacity: ${c.capacity}` : ''}${c.description ? ` — ${c.description}` : ''}`
          );
        }
      }

      // Check facilities in DB
      for (const f of b.facilities) {
        const hay = `${f.name} ${f.category} ${f.description} ${f.ratesText}`.toLowerCase();
        if (queryKeywords.some((kw) => hay.includes(kw))) {
          beachSnippets.push(
            `Facility/Amenity: **${f.name}**${f.price ? ` (${f.price})` : ''}${f.ratesText ? ` [${f.ratesText}]` : ''}${f.description ? ` — ${f.description}` : ''}`
          );
        }
      }

      // Check activities & amenities arrays
      const matchedActs = b.record.activities.filter((act) =>
        queryKeywords.some((kw) => act.toLowerCase().includes(kw))
      );
      if (matchedActs.length > 0) {
        beachSnippets.push(`Activities: **${matchedActs.join(', ')}**`);
      }

      const matchedAmens = b.record.amenities.filter((am) =>
        queryKeywords.some((kw) => am.toLowerCase().includes(kw))
      );
      if (matchedAmens.length > 0) {
        beachSnippets.push(`Amenities: **${matchedAmens.join(', ')}**`);
      }

      if (beachSnippets.length > 0) {
        matchedSnippets.push(`• **${b.record.name}:**\n  - ${beachSnippets.slice(0, 4).join('\n  - ')}`);
      }
    }

    if (matchedSnippets.length > 0) {
      return isCeb
        ? `Mao kini ang mga detalye para sa imong gipangutana:\n\n${matchedSnippets.join('\n\n')}`
        : `Here are the details for what you asked about:\n\n${matchedSnippets.join('\n\n')}`;
    }
  }

  return null;
}
