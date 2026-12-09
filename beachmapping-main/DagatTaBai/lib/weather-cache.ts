import type { WeatherData } from '@/lib/services/weather';

export const WEATHER_CACHE_KEY = 'dagat_weather_cache_v1';
export const WEATHER_CACHE_TTL_MS = 5 * 60 * 1000;

export interface CachedWeather {
  data: WeatherData;
  fetchedAt: number;
}

export function readCachedWeather(now: number = Date.now()): CachedWeather | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWeather | null;
    if (
      parsed?.data &&
      typeof parsed.fetchedAt === 'number' &&
      now - parsed.fetchedAt < WEATHER_CACHE_TTL_MS
    ) {
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function writeCachedWeather(data: WeatherData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      WEATHER_CACHE_KEY,
      JSON.stringify({ data, fetchedAt: Date.now() })
    );
  } catch {
    // Ignore storage write errors
  }
}

export async function fetchBinongkalanWeather(): Promise<WeatherData> {
  const response = await fetch('/api/weather', { cache: 'no-store' });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || 'Weather data is unavailable.');
  }
  const data = (await response.json()) as WeatherData;
  writeCachedWeather(data);
  return data;
}

export async function getSharedWeather(): Promise<WeatherData> {
  const cached = readCachedWeather();
  if (cached) return cached.data;
  return fetchBinongkalanWeather();
}
