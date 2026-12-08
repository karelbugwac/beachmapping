'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { DailyForecast, WeatherData } from '@/lib/services/weather';
import { WeatherIcon } from '@/components/weathericon';
import {
  SunVectorIcon,
  UmbrellaRainVectorIcon,
  PartlyCloudyVectorIcon,
  WaveTideVectorIcon,
  WindVectorIcon,
  WaterBottleVectorIcon,
  SunscreenSunglassesVectorIcon,
  SlipperCoralVectorIcon,
} from '@/components/coastal-tip-icons';

interface HomeBeachPlannerProps {
  weather: WeatherData | null;
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getSwimVerdict(day: DailyForecast): {
  label: string;
  badgeClass: string;
  bannerGradient: string;
  summary: string;
} {
  const rain = day.precipitationProbability ?? 0;
  const uv = day.uvIndexMax ?? 0;

  if (rain >= 60 || day.weatherCode >= 61) {
    return {
      label: 'Rainy Weather',
      badgeClass: 'bg-sky-500/20 text-sky-900 dark:text-sky-200 border-sky-400/40',
      bannerGradient: 'from-sky-50 via-cyan-50/70 to-slate-50 dark:from-sky-950/50 dark:via-slate-900 dark:to-neutral-950',
      summary: `${day.conditionLabel} with ${rain}% chance of rain. Expect passing showers, so a covered cottage is a good idea.`,
    };
  }

  if (rain >= 30 || day.weatherCode >= 51) {
    return {
      label: 'Light Clouds',
      badgeClass: 'bg-amber-400/25 text-amber-950 dark:text-amber-200 border-amber-400/40',
      bannerGradient: 'from-amber-50/70 via-sky-50/60 to-white dark:from-amber-950/30 dark:via-slate-900 dark:to-neutral-950',
      summary: `${day.conditionLabel} with ${rain}% chance of rain. Morning hours usually have the clearest water.`,
    };
  }

  if (day.high >= 33 || uv >= 8) {
    return {
      label: 'Sunny & Warm',
      badgeClass: 'bg-amber-400/25 text-amber-950 dark:text-amber-200 border-amber-400/40 dark:border-[var(--color-border)]',
      bannerGradient: 'from-amber-50 via-orange-50/50 to-sky-50/50 dark:from-amber-950/35 dark:via-neutral-900 dark:to-neutral-950',
      summary: `${day.conditionLabel} up to ${Math.round(day.high)}°C. Great weather for swimming, just remember your sunscreen.`,
    };
  }

  return {
    label: 'Great Beach Day',
    badgeClass: 'bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 border-emerald-400/40',
    bannerGradient: 'from-emerald-50/70 via-teal-50/60 to-sky-50/50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-neutral-950',
    summary: `${day.conditionLabel} with a ${Math.round(day.high)}°C high and only ${rain}% chance of rain. Ideal for a beach trip.`,
  };
}

function buildSimpleBeachTips(
  day: DailyForecast,
  weather: WeatherData | null,
  isToday: boolean
): Array<{ id: string; icon: React.ReactNode; text: string }> {
  const tips: Array<{ id: string; icon: React.ReactNode; text: string }> = [];
  const rain = day.precipitationProbability ?? 0;
  const uv = day.uvIndexMax;
  const isRainy = rain >= 40 || day.weatherCode >= 51;

  if (rain >= 55) {
    tips.push({
      id: 'rain',
      icon: <UmbrellaRainVectorIcon className="w-7 h-7 shrink-0" />,
      text: `High chance of rain (${rain}%). Bring an umbrella or dry bag, and book a covered cottage.`,
    });
  } else if (isRainy) {
    tips.push({
      id: 'rain-light',
      icon: <PartlyCloudyVectorIcon className="w-7 h-7 shrink-0" />,
      text: `There is a ${rain}% chance of rain. Swimming early between 7:00 AM and 10:30 AM is usually best.`,
    });
  } else {
    tips.push({
      id: 'clear',
      icon: <SunVectorIcon className="w-7 h-7 shrink-0" />,
      text: `Low chance of rain (${rain}%) with ${day.conditionLabel.toLowerCase()} skies. Great for swimming.`,
    });
  }

  if (isRainy) {
    tips.push({
      id: 'wet-pack',
      icon: <SlipperCoralVectorIcon className="w-7 h-7 shrink-0" />,
      text: `Expect wet sand and passing showers (${Math.round(day.low)}°C to ${Math.round(day.high)}°C). Pack non-slip sandals and extra dry clothes.`,
    });
  } else if (uv !== null && uv >= 8) {
    tips.push({
      id: 'uv',
      icon: <SunscreenSunglassesVectorIcon className="w-7 h-7 shrink-0" />,
      text: `Strong sunlight today (UV ${uv.toFixed(1)}) and ${Math.round(day.high)}°C heat. Wear sunscreen and drink plenty of water.`,
    });
  } else if (day.high >= 31) {
    tips.push({
      id: 'warm',
      icon: <WaterBottleVectorIcon className="w-7 h-7 shrink-0" />,
      text: `Warm ${Math.round(day.high)}°C afternoon ahead. Bring cold drinking water and a hat.`,
    });
  } else {
    tips.push({
      id: 'mild',
      icon: <WaterBottleVectorIcon className="w-7 h-7 shrink-0" />,
      text: `Comfortable ${Math.round(day.low)}°C to ${Math.round(day.high)}°C weather. Great for relaxing or walking by the shore.`,
    });
  }

  if (isToday && weather) {
    const waveText = weather.waveHeight !== null ? ` and waves around ${weather.waveHeight.toFixed(1)} m` : '';
    const hasWaves = weather.waveHeight !== null && weather.waveHeight >= 1.0;
    tips.push({
      id: 'sea',
      icon: hasWaves
        ? <WaveTideVectorIcon className="w-7 h-7 shrink-0" />
        : <WindVectorIcon className="w-7 h-7 shrink-0" />,
      text: `Wind is ${Math.round(weather.windSpeed)} km/h${waveText}. Always swim inside marked safe areas.`,
    });
  }

  return tips;
}

/* ── Decorative Coastal Calendar + Palm Tree Vector for Header (flush right-bottom, smooth taper) ── */
function PlannerCoastalVector() {
  return (
    <svg
      viewBox="0 0 260 140"
      className="pointer-events-none hidden md:block absolute right-0 bottom-0 w-56 lg:w-64 h-auto select-none"
      aria-hidden="true"
    >
      <path d="M0,140 Q55,112 115,120 T260,96 L260,140 Z" fill="#BAE6FD" opacity="0.7" />
      <path d="M35,140 Q95,104 155,122 T260,108 L260,140 Z" fill="#0284C7" opacity="0.88" />

      <g transform="translate(105, 18) rotate(4)">
        <rect x="0" y="6" width="84" height="82" rx="10" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
        <path d="M0 16C0 10.5 4.5 6 10 6H74C79.5 6 84 10.5 84 16V24H0V16Z" fill="#38BDF8" />
        <path d="M16 2v9M30 2v9M44 2v9M58 2v9M72 2v9" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
        <g stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round">
          <line x1="12" y1="36" x2="72" y2="36" />
          <line x1="12" y1="49" x2="72" y2="49" />
          <line x1="12" y1="62" x2="72" y2="62" />
          <line x1="26" y1="30" x2="26" y2="74" />
          <line x1="42" y1="30" x2="42" y2="74" />
          <line x1="58" y1="30" x2="58" y2="74" />
        </g>
      </g>

      <g transform="translate(174, 48)">
        <path d="M22 86 C20 60, 25 38, 32 22" stroke="#9A3412" strokeWidth="5.5" strokeLinecap="round" fill="none" />
        <path d="M32 22 C18 14, 6 20, 0 28 C12 24, 22 25, 32 22Z" fill="#16A34A" />
        <path d="M32 22 C24 8, 12 4, 4 6 C14 11, 23 16, 32 22Z" fill="#22C55E" />
        <path d="M32 22 C44 10, 56 12, 64 20 C52 17, 42 19, 32 22Z" fill="#16A34A" />
        <path d="M32 22 C46 22, 56 32, 58 42 C49 34, 40 28, 32 22Z" fill="#15803D" />
        <path d="M32 22 C26 28, 18 38, 16 48 C22 39, 27 31, 32 22Z" fill="#15803D" />
      </g>
    </svg>
  );
}

export function HomeBeachPlanner({ weather }: HomeBeachPlannerProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);

  const fourDays: DailyForecast[] = useMemo(
    () => (weather?.dailyForecast ? weather.dailyForecast.slice(0, 4) : []),
    [weather]
  );

  const baseDate = useMemo(
    () => (fourDays[0]?.date ? new Date(`${fourDays[0].date}T00:00:00`) : new Date()),
    [fourDays]
  );

  const calendarModel = useMemo(() => {
    const viewDate = new Date(baseDate.getFullYear(), baseDate.getMonth() + monthOffset, 1);
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const monthLabel = viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const firstDayWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const forecastMap = new Map<string, { index: number; forecast: DailyForecast }>();
    fourDays.forEach((f, idx) => {
      forecastMap.set(f.date, { index: idx, forecast: f });
    });

    const cells: Array<{
      key: string;
      dayNum: number | null;
      dateKey: string | null;
      forecastEntry: { index: number; forecast: DailyForecast } | null;
    }> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ key: `pad-${i}`, dayNum: null, dateKey: null, forecastEntry: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const cellDate = new Date(year, month, d);
      const dateKey = toDateKey(cellDate);
      cells.push({
        key: dateKey,
        dayNum: d,
        dateKey,
        forecastEntry: forecastMap.get(dateKey) ?? null,
      });
    }

    return { monthLabel, cells };
  }, [baseDate, monthOffset, fourDays]);

  const activeIndex = selectedIndex !== null && fourDays[selectedIndex] ? selectedIndex : null;
  const selectedDay = activeIndex !== null ? fourDays[activeIndex] : null;
  const verdict = selectedDay ? getSwimVerdict(selectedDay) : null;

  const dynamicTips = useMemo(() => {
    if (!selectedDay) return [];
    return buildSimpleBeachTips(selectedDay, weather, activeIndex === 0);
  }, [selectedDay, weather, activeIndex]);

  const handleTogglePlanner = () => {
    setCalendarOpen((prev) => {
      const next = !prev;
      if (next && selectedIndex === null && fourDays.length > 0) {
        setSelectedIndex(0);
      }
      return next;
    });
  };

  return (
    <section
      id="beach-planner"
      aria-label="4-Day Beach Planner"
      className="ui-card shadow-sm overflow-hidden transition-all"
    >
      <div className="relative bg-[var(--color-surface)] px-5 py-6 sm:p-7 overflow-hidden">
        <PlannerCoastalVector />

        <div className="relative z-10 max-w-xl mx-auto flex flex-col items-center text-center space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <CalendarIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[var(--color-title)] shrink-0" aria-hidden="true" />
            <h2 className="ui-modal-title">
              Beach Day Planner
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[length:var(--font-feedback)] font-medium bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)]">
              4-Day Forecast
            </span>
          </div>

          <p className="ui-card-body">
            Check the 4-day weather forecast and simple trip tips before you go.
          </p>

          <button
            type="button"
            onClick={handleTogglePlanner}
            aria-expanded={calendarOpen}
            className="btn-secondary"
          >
            <span>{calendarOpen ? 'Hide Calendar' : 'Open Calendar'}</span>
            {calendarOpen ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* ── EXPANDABLE CALENDAR + DAY SPOTLIGHT ── */}
      {calendarOpen && (
        <div className="border-t border-[var(--color-border)] p-4 sm:p-6 bg-[var(--color-bg)]">
          {fourDays.length === 0 ? (
            <div className="py-8 text-center ui-card-body">
              4-day forecast is currently unavailable. Please check the{' '}
              <Link href="/weather" className="underline font-semibold text-[var(--color-title)]">
                Weather page
              </Link>
              .
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
              {/* Left: Interactive Month Calendar */}
              <div className="lg:col-span-5 ui-card p-4 sm:p-5 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                    {calendarModel.monthLabel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMonthOffset((m) => Math.max(0, m - 1))}
                      disabled={monthOffset <= 0}
                      aria-label="Previous month"
                      className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-bg)] disabled:opacity-35 cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMonthOffset((m) => Math.min(2, m + 1))}
                      disabled={monthOffset >= 2}
                      aria-label="Next month"
                      className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-bg)] disabled:opacity-35 cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Weekday headers */}
                <div className="grid grid-cols-7 gap-1.5 text-center mb-2">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((wd) => (
                    <span
                      key={wd}
                      className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] py-1"
                    >
                      {wd}
                    </span>
                  ))}
                </div>

                {/* Month Grid */}
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarModel.cells.map((cell) => {
                    if (cell.dayNum === null) {
                      return <div key={cell.key} className="h-11 sm:h-12" />;
                    }
                    const entry = cell.forecastEntry;
                    if (!entry) {
                      return (
                        <button
                          key={cell.key}
                          type="button"
                          disabled
                          title="Forecast not available for this date"
                          className="h-11 sm:h-12 rounded-xl flex items-center justify-center text-[length:var(--font-feedback)] text-[var(--color-text-secondary)] opacity-50 cursor-not-allowed select-none"
                        >
                          {cell.dayNum}
                        </button>
                      );
                    }

                    const isSelected = activeIndex === entry.index;
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        onClick={() => setSelectedIndex(entry.index)}
                        className={`h-11 sm:h-12 rounded-xl flex flex-col items-center justify-center transition-colors cursor-pointer border ${
                          isSelected
                            ? 'bg-[var(--color-bg)] text-[var(--color-title)] border-[var(--field-focus)] ring-2 ring-[var(--field-focus)] font-semibold'
                            : 'bg-[var(--color-bg)] text-[var(--color-title)] border-[var(--color-border)] hover:border-[var(--field-focus)] font-medium'
                        }`}
                      >
                        <span className="text-[length:var(--font-feedback)] font-semibold leading-none">{cell.dayNum}</span>
                        <span className="text-[10px] leading-none mt-1 opacity-85">
                          {Math.round(entry.forecast.high)}°
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-3.5 pt-3 border-t border-[var(--color-border)] text-[length:var(--font-feedback)] text-[var(--color-text-secondary)] text-center">
                  Tap any highlighted date to see the forecast and trip tips.
                </p>
              </div>

              {/* Right: Day Spotlight */}
              <div className="lg:col-span-7 space-y-4">
                {selectedDay && verdict ? (
                  <>
                    <div
                      className="ui-card p-5 sm:p-6 shadow-xs space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <WeatherIcon
                            code={selectedDay.weatherCode}
                            rainProbability={selectedDay.precipitationProbability}
                            alt={selectedDay.conditionLabel}
                            className="w-14 h-14 shrink-0 drop-shadow-md"
                          />
                          <div>
                            <p className="ui-feedback text-[var(--color-text-secondary)]">
                              {new Date(`${selectedDay.date}T00:00:00`).toLocaleDateString('en-US', {
                                weekday: 'long',
                                month: 'long',
                                day: 'numeric',
                              })}
                            </p>
                            <h3 className="ui-card-title">
                              {selectedDay.conditionLabel || 'Fair Coastal Weather'}
                            </h3>
                          </div>
                        </div>

                        <span className="px-3.5 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] text-[length:var(--font-feedback)] font-medium text-[var(--color-title)]">
                          {verdict.label}
                        </span>
                      </div>

                      <p className="ui-card-body">
                        {verdict.summary}
                      </p>

                      {/* Weather Metric Chips */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                        <div className="rounded-xl bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                          <div className="flex items-center gap-1.5 text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/weather-icons/thermometer.svg" alt="" className="w-4 h-4" />
                            <span>Temp</span>
                          </div>
                          <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] mt-1">
                            {Math.round(selectedDay.high)}° / {Math.round(selectedDay.low)}°C
                          </p>
                        </div>

                        <div className="rounded-xl bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                          <div className="flex items-center gap-1.5 text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/weather-icons/umbrella.svg" alt="" className="w-4 h-4" />
                            <span>Rain Risk</span>
                          </div>
                          <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] mt-1">
                            {selectedDay.precipitationProbability ?? 10}%
                          </p>
                        </div>

                        <div className="rounded-xl bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                          <div className="flex items-center gap-1.5 text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/weather-icons/uv-index.svg" alt="" className="w-4 h-4" />
                            <span>Max UV</span>
                          </div>
                          <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] mt-1">
                            {selectedDay.uvIndexMax !== null ? selectedDay.uvIndexMax.toFixed(1) : 'Moderate'}
                          </p>
                        </div>

                        <div className="rounded-xl bg-[var(--color-bg)] p-3 border border-[var(--color-border)]">
                          <div className="flex items-center gap-1.5 text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/weather-icons/wind.svg" alt="" className="w-4 h-4" />
                            <span>{activeIndex === 0 ? 'Wind' : 'Sea Breeze'}</span>
                          </div>
                          <p className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] mt-1">
                            {activeIndex === 0 && weather ? `${Math.round(weather.windSpeed)} km/h` : 'Light'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Trip Tips */}
                    <div className="ui-card p-5 shadow-xs space-y-3">
                      <div className="flex items-center gap-2 text-[length:var(--font-label)] font-semibold uppercase tracking-wider text-[var(--color-title)]">
                        <span>Trip Tips</span>
                      </div>
                      <ul className="space-y-3">
                        {dynamicTips.map((tip) => (
                          <li key={tip.id} className="flex items-center gap-3 ui-card-body">
                            {tip.icon}
                            <span>{tip.text}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[var(--color-border)] p-8 text-center ui-card-body">
                    Click any highlighted date on the calendar to view the forecast and trip tips.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
