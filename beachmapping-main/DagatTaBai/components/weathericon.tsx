'use client';

import React from 'react';
import {
  Moon,
  CloudMoon,
  CloudRain,
  CloudDrizzle,
  CloudLightning,
  CloudFog,
  Cloudy,
} from 'lucide-react';

interface WeatherIconProps {
  code: number;
  rainProbability?: number | null;
  isNight?: boolean;
  alt?: string;
  className?: string;
}

export function resolveWeatherIconSrc(code: number, rainProbability?: number | null): string {
  if (code >= 95) return '/weather-icons/thunderstorms-rain.svg';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 86)) {
    return '/weather-icons/rain.svg';
  }
  if (code >= 51 && code <= 57) return '/weather-icons/drizzle.svg';
  if (code >= 45 && code <= 48) return '/weather-icons/fog.svg';
  if (code === 0) return '/weather-icons/clear-day.svg';
  if (code === 1) return '/weather-icons/partly-cloudy-day.svg';
  if (code === 2) {
    return rainProbability !== null && rainProbability !== undefined && rainProbability >= 70
      ? '/weather-icons/drizzle.svg'
      : '/weather-icons/partly-cloudy-day.svg';
  }
  if (code === 3) {
    return rainProbability !== null && rainProbability !== undefined && rainProbability >= 70
      ? '/weather-icons/rain.svg'
      : '/weather-icons/overcast-day.svg';
  }
  return '/weather-icons/cloudy.svg';
}

function NightWeatherIcon({ code, className }: { code: number; className: string }) {
  if (code >= 95) return <CloudLightning className={className} aria-hidden="true" />;
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 86)) {
    return <CloudRain className={className} aria-hidden="true" />;
  }
  if (code >= 51 && code <= 57) return <CloudDrizzle className={className} aria-hidden="true" />;
  if (code >= 45 && code <= 48) return <CloudFog className={className} aria-hidden="true" />;
  if (code === 0) return <Moon className={className} aria-hidden="true" />;
  if (code === 1 || code === 2) return <CloudMoon className={className} aria-hidden="true" />;
  return <Cloudy className={className} aria-hidden="true" />;
}

export function WeatherIcon({
  code,
  rainProbability,
  isNight = false,
  alt = 'Weather condition',
  className = 'w-12 h-12',
}: WeatherIconProps) {
  if (isNight) {
    return <NightWeatherIcon code={code} className={className} />;
  }
  const src = resolveWeatherIconSrc(code, rainProbability);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} loading="lazy" decoding="async" />
  );
}
