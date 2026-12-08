import type { WeatherData } from './weather';
import type { CurrentTideState } from './tideinterpolation';

export interface ActivityAssessment {
  activity: string;
  status: string;
  statusStyle: string;
  note: string;
}

export function getActivityAssessments(
  weather: WeatherData | null,
  tide: CurrentTideState | null
): ActivityAssessment[] {
  if (!weather) return [];

  const storm = weather.weatherCode >= 95;
  const rain =
    (weather.weatherCode >= 51 && weather.weatherCode <= 67) ||
    (weather.weatherCode >= 80 && weather.weatherCode <= 82);
  const roughWaves = weather.waveHeight !== null && weather.waveHeight >= 1.5;
  const strongWind = weather.windSpeed >= 30;
  const nearLowTide =
    tide !== null &&
    ((tide.previousExtreme.type === 'low' && tide.percentageBetween < 50) ||
      (tide.nextExtreme.type === 'low' && tide.percentageBetween >= 50));
  const highTide = tide !== null && tide.currentHeight >= 1.8;

  const reasons = {
    storm: storm ? 'thunderstorm' : null,
    rain: rain ? 'rain' : null,
    waves: roughWaves ? `waves ${weather.waveHeight?.toFixed(1)} m` : null,
    swell:
      weather.swellHeight !== null && weather.swellHeight >= 1.2
        ? `swell ${weather.swellHeight.toFixed(1)} m`
        : null,
    wind: strongWind ? `wind ${weather.windSpeed.toFixed(0)} km/h` : null,
    tide: nearLowTide
      ? `tide ${tide?.status.toLowerCase()} (${tide?.currentHeight.toFixed(1)} m estimate)`
      : highTide
        ? 'high tide'
        : null,
  };

  const makeAssessment = (activity: string, signals: (string | null)[]): ActivityAssessment => {
    const activeSignals = signals.filter((signal): signal is string => Boolean(signal));
    const caution = activeSignals.length > 0;
    const limitedData = weather.waveHeight === null || weather.swellHeight === null || tide === null;
    return {
      activity,
      status: caution ? 'Use caution' : limitedData ? 'Limited data' : 'No warning detected',
      statusStyle: caution
        ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-neutral-800 dark:text-amber-200 dark:border-[var(--color-border)]'
        : limitedData
          ? 'bg-[var(--color-bg)] text-[var(--color-text-secondary)] border border-[var(--color-border)]'
          : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
      note: caution
        ? `Current readings: ${activeSignals.join(', ')}. Follow resort boundaries and ask staff before entering the water.`
        : limitedData
          ? 'Some readings are unavailable, so this guidance may be incomplete. Follow resort signs and ask staff.'
          : 'No warning was detected in the available readings. This is not a safety guarantee; follow resort signs and staff.',
    };
  };

  return [
    makeAssessment('Swimming', [reasons.storm, reasons.rain, reasons.waves, strongWind ? reasons.wind : null]),
    makeAssessment('Snorkeling', [reasons.storm, reasons.rain, reasons.waves, reasons.swell]),
    makeAssessment('Shoreline walking', [reasons.storm, reasons.wind, reasons.tide]),
    makeAssessment('Kayaking & boating', [reasons.storm, reasons.wind, reasons.waves, reasons.swell, nearLowTide ? reasons.tide : null]),
  ];
}
