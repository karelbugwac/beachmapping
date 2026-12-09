import type { DailyForecast, WeatherData } from './weather';

export const BEACH_DAY_THRESHOLDS = {
  stormCode: 95,
  rainCodeMin: 61,
  rainCodeMax: 82,
  drizzleCodeMin: 51,
  rainChanceHigh: 60,
  rainChanceModerate: 40,
  uvHigh: 8,
  uvModerate: 6,
  forecastHighHot: 33,
  feelsLikeHot: 34,
  currentTempHot: 31,
  windStrong: 25,
  waveRough: 1.2,
} as const;

export type BeachDayVerdict = 'good' | 'caution' | 'not-recommended';

export type BeachTipIconKey =
  | 'sun'
  | 'storm'
  | 'umbrella'
  | 'cloud'
  | 'moon'
  | 'lifevest'
  | 'wave'
  | 'wind'
  | 'water'
  | 'sunscreen'
  | 'slippers';

export interface BeachDayTip {
  id: string;
  icon: BeachTipIconKey;
  text: string;
}

export interface BeachDayPlan {
  verdict: BeachDayVerdict;
  verdictLabel: 'Good to go' | 'Go with caution' | 'Not recommended';
  reason: string;
  tips: BeachDayTip[];
}

const VERDICT_LABELS: Record<BeachDayVerdict, BeachDayPlan['verdictLabel']> = {
  good: 'Good to go',
  caution: 'Go with caution',
  'not-recommended': 'Not recommended',
};

function isRainCode(code: number): boolean {
  const t = BEACH_DAY_THRESHOLDS;
  return (code >= t.rainCodeMin && code <= t.rainCodeMax) || (code >= t.drizzleCodeMin && code <= 57);
}

export function getBeachDayPlan(
  day: DailyForecast,
  live: WeatherData | null,
  isToday: boolean
): BeachDayPlan {
  const t = BEACH_DAY_THRESHOLDS;

  const rainChance =
    isToday && live?.precipitationProbability !== null && live?.precipitationProbability !== undefined
      ? live.precipitationProbability
      : (day.precipitationProbability ?? 0);

  const uv =
    isToday && live?.uvIndex !== null && live?.uvIndex !== undefined
      ? live.uvIndex
      : (day.uvIndexMax ?? 0);

  const feelsLike = isToday && live
    ? (live.heatIndex?.heatIndexCelsius ?? live.temperature)
    : null;
  const forecastHigh = day.high;

  const wind = isToday ? live?.windSpeed ?? null : null;
  const wave = isToday ? live?.waveHeight ?? null : null;
  const isNight = isToday && live ? !live.isDay : false;
  const code = day.weatherCode;

  const storm = code >= t.stormCode;
  const heavyRain = storm || (code >= t.rainCodeMin && code <= t.rainCodeMax) || rainChance >= t.rainChanceHigh;
  const someRain = !heavyRain && (isRainCode(code) || rainChance >= t.rainChanceModerate);
  const highUv = uv >= t.uvHigh;
  const hot = forecastHigh >= t.forecastHighHot || (feelsLike !== null && feelsLike >= t.feelsLikeHot);
  const roughSea = (wave !== null && wave >= t.waveRough) || (wind !== null && wind >= t.windStrong);

  const tips: BeachDayTip[] = [];
  const reasons: string[] = [];
  let level: BeachDayVerdict = 'good';

  const worsen = (next: BeachDayVerdict) => {
    if (next === 'not-recommended') level = 'not-recommended';
    else if (next === 'caution' && level === 'good') level = 'caution';
  };

  if (isNight) {
    worsen('not-recommended');
    reasons.push('night time with low visibility');
    tips.push({
      id: 'night',
      icon: 'moon',
      text: 'It is night time at the coast. Avoid swimming and going to the beach after dark — visibility is low and there are no lifeguards on duty.',
    });
  }

  if (storm) {
    worsen('not-recommended');
    reasons.push('thunderstorms expected');
    tips.push(
      {
        id: 'storm-shelter',
        icon: 'storm',
        text: `${day.conditionLabel} is expected. Stay indoors or in a covered cottage until the storm passes.`,
      },
      {
        id: 'storm-water',
        icon: 'umbrella',
        text: 'Do not enter the water during a thunderstorm — lightning risk is high. Postpone swimming, boating, and water sports.',
      }
    );
  } else if (heavyRain) {
    worsen('not-recommended');
    reasons.push(`${rainChance}% chance of rain`);
    tips.push(
      {
        id: 'rain-umbrella',
        icon: 'umbrella',
        text: `High chance of rain (${rainChance}%). Bring an umbrella or raincoat and pack a dry bag for your phone and valuables.`,
      },
      {
        id: 'rain-swim',
        icon: 'cloud',
        text: 'Swimming is not recommended in heavy rain — visibility is poor and waves and currents are stronger. Enjoy the covered areas instead.',
      }
    );
  } else if (someRain) {
    worsen('caution');
    reasons.push(`${rainChance}% chance of rain`);
    tips.push({
      id: 'rain-light',
      icon: 'umbrella',
      text: `There is a ${rainChance}% chance of rain (${day.conditionLabel.toLowerCase()}). Pack an umbrella or light raincoat just in case.`,
    });
  }

  if (highUv) {
    worsen('caution');
    reasons.push(`UV index ${uv.toFixed(0)}`);
    tips.push({
      id: 'uv',
      icon: 'sunscreen',
      text: `Strong sun today (UV ${uv.toFixed(1)}). Apply SPF 50+ sunscreen, wear a hat and sunglasses, and avoid the midday sun between 11 AM and 3 PM.`,
    });
  }

  if (hot) {
    worsen('caution');
    reasons.push(`high of ${Math.round(forecastHigh)}°C`);
    tips.push({
      id: 'heat',
      icon: 'water',
      text: `Hot day ahead${feelsLike !== null ? ` (feels like ${Math.round(feelsLike)}°C)` : ` up to ${Math.round(forecastHigh)}°C`}. Bring plenty of drinking water, take shade breaks, and avoid strenuous activity at midday.`,
    });
  }

  if (roughSea) {
    worsen('caution');
    const details = [
      wind !== null ? `${Math.round(wind)} km/h wind` : null,
      wave !== null ? `${wave.toFixed(1)} m waves` : null,
    ].filter(Boolean).join(' and ');
    reasons.push(details || 'rough sea conditions');
    tips.push({
      id: 'sea',
      icon: wave !== null && wave >= t.waveRough ? 'wave' : 'wind',
      text: `Caution at sea: ${details}. Swim only near shore inside marked safe areas, and avoid small boats today.`,
    });
  }

  if (level === 'good' && tips.length === 0) {
    reasons.push(`${day.conditionLabel.toLowerCase()} with a ${Math.round(forecastHigh)}°C high`);
    tips.push(
      {
        id: 'good-sun',
        icon: 'sun',
        text: `${day.conditionLabel} skies and only ${rainChance}% chance of rain — good conditions for the beach.`,
      },
      {
        id: 'good-checklist',
        icon: 'slippers',
        text: 'Short checklist: drinking water, a towel, aqua shoes for rocky coves, and check the tide schedule before swimming.',
      }
    );
  }

  if (reasons.length === 0) {
    reasons.push(`${day.conditionLabel.toLowerCase()} conditions`);
  }

  return {
    verdict: level,
    verdictLabel: VERDICT_LABELS[level],
    reason: reasons.join('; '),
    tips,
  };
}
