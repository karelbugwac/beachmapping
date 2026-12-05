'use client';

import React, { useState, useEffect, useId } from 'react';
import { calculateCurrentTide, type TideExtreme } from '@/lib/services/tideinterpolation';

interface TideCardProps {
  extremes: TideExtreme[];
  attribution?: string | null;
}

export default function TideCard({ extremes, attribution }: TideCardProps) {
  const [now, setNow] = useState<Date | null>(null);
  const clipId = useId().replace(/:/g, '');

  useEffect(() => {
    const initialTimer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 60000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, []);

  if (!now) {
    return (
      <div className="ui-card container-box space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="skeleton h-5 w-32" />
          <div className="skeleton h-6 w-36 !rounded-full" />
        </div>
        <div className="skeleton h-16 w-full" />
        <div className="skeleton h-28 w-full" />
      </div>
    );
  }

  if (!extremes || extremes.length < 2) {
    return (
      <div className="ui-card">
        <h3 className="ui-card-title uppercase tracking-wider">
          Tide Status
        </h3>
        <p className="mt-3 ui-card-body">Tide readings are currently unavailable.</p>
      </div>
    );
  }

  // Sort extremes by time
  const sorted = [...extremes].sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

  // Get today's extremes in Manila timezone
  const manilaNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
  const manilaToday = new Date(manilaNow.getFullYear(), manilaNow.getMonth(), manilaNow.getDate());
  const todayExtremes = sorted.filter((extreme) => {
    const extremeDate = new Date(new Date(extreme.time).toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
    const extremeDay = new Date(extremeDate.getFullYear(), extremeDate.getMonth(), extremeDate.getDate());
    return extremeDay.getTime() === manilaToday.getTime();
  });

  // Find next tide (can be today or tomorrow)
  const nextTide = sorted.find((extreme) => new Date(extreme.time).getTime() > now.getTime());

  // Calculate current tide state
  const currentTide = calculateCurrentTide(sorted, now);

  // Format time in Manila timezone (12-hour with AM/PM)
  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    const manilaDate = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
    const hours = manilaDate.getHours();
    const minutes = manilaDate.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const h12 = hours % 12 || 12;
    return `${h12}:${minutes.toString().padStart(2, '0')} ${ampm}`;
  };

  // Calculate countdown to next tide
  const getCountdown = (isoString: string) => {
    const diff = new Date(isoString).getTime() - now.getTime();
    if (diff <= 0) return 'now';
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    if (hours === 0) return `in ${minutes}m`;
    return `in ${hours}h ${minutes}m`;
  };

  const isRising = currentTide?.status === 'Rising' || (!currentTide && nextTide?.type === 'high');
  const isFalling = currentTide?.status === 'Falling' || (!currentTide && nextTide?.type === 'low');
  const tideLabel = isRising ? 'Rising Tide (Gataob)' : isFalling ? 'Falling Tide (Gahunas)' : 'Turning Tide';

  // Sample tide every 10 minutes from 00:00 to 24:00 Manila time
  const samples: { time: Date; height: number }[] = [];
  for (let i = 0; i <= 1440; i += 10) {
    const sampleTime = new Date(manilaToday);
    sampleTime.setHours(0, i, 0, 0);
    const sampleHeight = calculateCurrentTide(sorted, sampleTime)?.currentHeight ?? 0;
    samples.push({ time: sampleTime, height: sampleHeight });
  }

  // Calculate min/max for scaling
  const allHeights = [...samples.map((s) => s.height), ...todayExtremes.map((e) => e.height)];
  const lo = Math.min(...allHeights);
  const hi = Math.max(...allHeights);

  // SVG constants
  const W = 720;
  const H = 100;
  const TOP = 16;
  const BOT = 10;

  const x = (minutes: number) => (minutes / 1440) * W;
  const y = (height: number) => TOP + (H - TOP - BOT) * (1 - (height - lo) / (hi - lo || 1));

  const linePoints = samples.map((s) => {
    const minutes = s.time.getHours() * 60 + s.time.getMinutes();
    return `${x(minutes).toFixed(1)},${y(s.height).toFixed(1)}`;
  });
  const linePath = `M${linePoints.join(' L')}`;
  const areaPath = `${linePath} L${W} ${H} L 0 ${H} Z`;

  const nowMinutes = manilaNow.getHours() * 60 + manilaNow.getMinutes();
  const nowY = y(currentTide?.currentHeight ?? 0);

  return (
    <div className="ui-card container-box space-y-3">
      {/* Top Header: Waves icon removed, arrow removed from status pill */}
      <div className="flex items-center justify-between gap-3">
        <h3 className="ui-card-title uppercase tracking-wider">
          Tide Status
        </h3>

        {/* Clean status pill without arrow */}
        <span
          className="inline-flex items-center px-3 py-1 rounded-full ui-feedback border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]"
        >
          {tideLabel}
        </span>
      </div>

      {/* Current Water Level & Next Tide */}
      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
        <div>
          <span className="ui-feedback text-[var(--color-text-secondary)]">Estimated Tide Height</span>
          <div className="text-[length:var(--font-h2)] font-bold text-[var(--color-title)] tracking-tight">
            {currentTide ? `${currentTide.currentHeight.toFixed(1)} m` : '--'}
          </div>
          <span className="ui-feedback text-[var(--color-text-secondary)]">
            {currentTide?.status ?? 'Tide trend unavailable'}
          </span>
        </div>

        <div>
          <span className="ui-feedback text-[var(--color-text-secondary)]">
            Next: {nextTide?.type === 'high' ? 'High Tide' : 'Low Tide'}
          </span>
          <div className="text-[length:var(--font-h2)] font-bold text-[var(--color-title)] tracking-tight">
            {nextTide ? formatTime(nextTide.time) : '--'}
          </div>
          <span className="ui-feedback text-[var(--color-text-secondary)]">
            {nextTide ? `${getCountdown(nextTide.time)} · ${nextTide.height.toFixed(1)} m` : ''}
          </span>
        </div>
      </div>

      {/* 24-Hour Wave Cycle Curve (Compact height) */}
      <div className="relative h-[90px] pt-1">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <defs>
            <linearGradient id={`grad-dive-${clipId}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--color-brand-navy)" stopOpacity="0.25" />
              <stop offset="100%" stopColor="var(--color-brand-navy)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Area fill */}
          <path d={areaPath} fill={`url(#grad-dive-${clipId})`} />

          {/* Stroke curve line */}
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-brand-navy)"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* High / Low Tide Marker Dots on Curve */}
        {todayExtremes.map((extreme, i) => {
          const extremeDate = new Date(new Date(extreme.time).toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
          const minutes = extremeDate.getHours() * 60 + extremeDate.getMinutes();
          const dotX = (minutes / 1440) * 100;
          const dotY = (y(extreme.height) / H) * 100;

          return (
            <div
              key={i}
              className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--color-surface)] shadow-xs cursor-help"
              style={{
                left: `${dotX}%`,
                top: `${dotY}%`,
                backgroundColor: extreme.type === 'high'
                  ? 'var(--color-brand-navy)'
                  : 'var(--color-peach)',
              }}
              title={`${extreme.type === 'high' ? 'High Tide' : 'Low Tide'}: ${extreme.height.toFixed(1)}m at ${formatTime(extreme.time)}`}
            />
          );
        })}

        {/* Current Time ("Now") Marker */}
        <div
          className="absolute inset-y-0 flex -translate-x-1/2 flex-col items-center pointer-events-none"
          style={{ left: `${(nowMinutes / 1440) * 100}%` }}
        >
          <div className="rounded-full bg-[var(--color-navy)] px-1.5 py-0.2 text-[9px] font-bold text-white shadow-xs">
            Now
          </div>
          <div className="w-px flex-1 border-l border-dashed border-[var(--color-border)]" />
        </div>

        {/* Current Level Dot on curve */}
        <div
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--color-brand-navy)] ring-2 ring-[var(--color-surface)] shadow-xs pointer-events-none"
          style={{
            left: `${(nowMinutes / 1440) * 100}%`,
            top: `${(nowY / H) * 100}%`,
          }}
        />
      </div>

      {/* 24-Hour Timeline Labels */}
      <div className="flex justify-between text-[11px] text-[var(--color-text-secondary)] font-medium px-1">
        <span>12 AM</span>
        <span>6 AM</span>
        <span>12 PM</span>
        <span>6 PM</span>
        <span>12 AM</span>
      </div>

      {/* Today's Schedule Row */}
      <div className="pt-2 border-t border-[var(--color-border)]">
        <div className="ui-feedback text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
          Today&apos;s Tide Schedule
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {todayExtremes.map((extreme, i) => {
            const isPassed = new Date(extreme.time).getTime() < now.getTime();
            const isNext = nextTide?.time === extreme.time;
            const time = formatTime(extreme.time);

            return (
              <div
                key={i}
                className={`rounded-lg border p-2 text-center transition-all ${
                  isPassed
                    ? 'opacity-45 border-[var(--color-border)] bg-[var(--color-bg)]'
                    : isNext
                    ? 'border-[var(--field-focus)] bg-[var(--color-surface)] ring-1 ring-[var(--field-focus)]/40'
                    : 'border-[var(--color-border)] bg-[var(--color-bg)]'
                }`}
              >
                <div className="text-[length:var(--font-label)] font-semibold flex items-center justify-center gap-1">
                  <span className="text-[var(--color-title)]">
                    {extreme.type === 'high' ? 'High' : 'Low'}
                  </span>
                  {isNext && <span className="text-[10px] bg-[var(--color-navy)] text-white px-1.5 rounded-xs">Next</span>}
                </div>
                <div className="ui-card-title mt-0.5">{time}</div>
                <div className="ui-feedback text-[var(--color-text-secondary)]">{extreme.height.toFixed(1)} m</div>
              </div>
            );
          })}
        </div>
      </div>
      {attribution && (
        <p className="pt-2 ui-feedback text-[var(--color-text-secondary)]">
          <a href="https://openwaters.io/api/tides/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
            OpenWaters
          </a>
          {' · '}
          <a href="https://doi.org/10.17882/109129" target="_blank" rel="noreferrer" className="underline underline-offset-2">
            {attribution.split(' · ')[1] ?? 'TICON-4 (Hart-Davis et al., 2025)'}
          </a>
          {' · '}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
            CC BY 4.0
          </a>
        </p>
      )}
    </div>
  );
}
