'use client';

import React from 'react';

interface WeatherIconProps {
  code: number;
  rainProbability?: number | null;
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

export function WeatherIcon({
  code,
  rainProbability,
  alt = 'Weather condition',
  className = 'w-12 h-12',
}: WeatherIconProps) {
  const src = resolveWeatherIconSrc(code, rainProbability);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} loading="lazy" decoding="async" />
  );
}
