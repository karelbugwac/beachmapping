'use client';

import { useId, useMemo, useState } from 'react';
import { Copy } from 'lucide-react';

export interface VisitsBarPoint {
  date: string;
  label: string;
  dayOfMonth: number;
  value: number;
}

interface VisitsBarChartProps {
  title: string;
  data: VisitsBarPoint[] | null;
  pageUrl?: string;
}

const LEFT = 44;
const RIGHT = 680;
const TOP = 36;
const BASELINE = 210;
const PLOT_HEIGHT = BASELINE - TOP;

function formatVisits(value: number) {
  return `${value.toLocaleString('en-US')} ${value === 1 ? 'visit' : 'visits'}`;
}

function fillMissingDays(data: VisitsBarPoint[]) {
  const pointsByDate = new Map(data.map((point) => [point.date, point]));
  const latestDate = data.reduce(
    (latest, point) => (point.date > latest ? point.date : latest),
    '',
  );
  const parsedLatest = latestDate ? new Date(`${latestDate}T00:00:00.000Z`) : new Date();
  const endDate = Number.isNaN(parsedLatest.getTime()) ? new Date() : parsedLatest;

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(endDate);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    const dateString = date.toISOString().slice(0, 10);
    const existing = pointsByDate.get(dateString);

    return {
      date: dateString,
      label: existing?.label ?? new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        timeZone: 'UTC',
      }).format(date),
      dayOfMonth: existing?.dayOfMonth ?? date.getUTCDate(),
      value: Math.max(0, existing?.value ?? 0),
    };
  });
}

function formattedDate(date: string, weekday: 'short' | 'long') {
  return new Intl.DateTimeFormat('en-US', {
    weekday,
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00.000Z`));
}

export function VisitsBarChart({ title, data, pageUrl }: VisitsBarChartProps) {
  const titleId = useId();
  const [copyStatus, setCopyStatus] = useState('');
  const days = useMemo(() => (data ? fillMissingDays(data) : []), [data]);
  const total = days.reduce((sum, day) => sum + day.value, 0);
  const average = total / 7;
  const maxValue = Math.max(1, ...days.map((day) => day.value));
  const peakIndex = days.reduce(
    (peak, day, index) => (day.value > days[peak].value ? index : peak),
    0,
  );
  const peakDay = total > 0 ? days[peakIndex] : null;
  const xStep = (RIGHT - LEFT) / days.length;
  const barWidth = Math.min(48, xStep * 0.52);
  const ticks = maxValue >= 3
    ? Array.from({ length: 3 }, (_, index) => Math.ceil((maxValue * (index + 1)) / 3))
    : [];

  const handleCopyLink = async () => {
    if (!pageUrl) return;

    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopyStatus('Page link copied.');
    } catch (error) {
      console.error('Unable to copy the owner page link:', error);
      setCopyStatus('Unable to copy the page link. Please copy it from your browser.');
    }
  };

  return (
    <section aria-labelledby={titleId} className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            className="font-display text-lg font-bold text-[#124067] dark:text-brand-teal-300"
            id={titleId}
          >
            {title}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-neutral-400">
            Resort page views over the last 7 days.
          </p>
        </div>
        {data === null ? (
          <span
            aria-hidden="true"
            className="h-8 w-40 animate-pulse rounded-full bg-slate-100 motion-reduce:animate-none dark:bg-neutral-800"
          />
        ) : (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-[#E8E0CE] bg-[#FAF6EE] px-3 py-1.5 font-semibold text-[#124067] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
              {formatVisits(total)}
            </span>
            <span className="rounded-full border border-[#E8E0CE] bg-[#FAF6EE] px-3 py-1.5 font-semibold text-[#124067] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
              {average.toFixed(1)} / day
            </span>
            {peakDay && (
              <span className="rounded-full border border-[#E8E0CE] bg-[#FAF6EE] px-3 py-1.5 font-semibold text-[#124067] dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100">
                Peak: {new Intl.DateTimeFormat('en-US', {
                  month: 'short',
                  day: 'numeric',
                  timeZone: 'UTC',
                }).format(new Date(`${peakDay.date}T12:00:00.000Z`))}
              </span>
            )}
          </div>
        )}
      </header>

      {data === null ? (
        <div
          aria-busy="true"
          aria-label="Loading visitor activity"
          className="w-full animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-neutral-800"
          style={{ aspectRatio: '700 / 280' }}
        />
      ) : total === 0 ? (
        <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-[#E8E0CE] px-5 py-7 text-center dark:border-neutral-700">
          <p className="text-sm font-semibold text-[#124067] dark:text-neutral-100">
            No visitors yet this week. Share your page link to get started.
          </p>
          {pageUrl && (
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#124067] px-4 text-sm font-bold text-white transition-colors hover:bg-[#0D3452] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FBC256] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-900"
            >
              <Copy aria-hidden="true" className="h-4 w-4" />
              Copy page link
            </button>
          )}
          <p aria-live="polite" className="mt-2 text-xs text-slate-600 dark:text-neutral-400">
            {copyStatus}
          </p>
        </div>
      ) : (
        <>
          <div className="w-full" style={{ aspectRatio: '700 / 280' }}>
            <svg
              aria-label={`Resort page views for the last 7 days: ${formatVisits(total)} in total${peakDay ? `, with the peak on ${formattedDate(peakDay.date, 'long')}` : ''}`}
              className="h-full w-full"
              role="img"
              viewBox="0 0 700 280"
            >
              {ticks.map((tick) => {
                const y = BASELINE - (tick / maxValue) * PLOT_HEIGHT;
                return (
                  <g key={tick}>
                    <line
                      className="stroke-[#E8E0CE] dark:stroke-neutral-700"
                      strokeDasharray="4 5"
                      strokeWidth="1"
                      x1={LEFT}
                      x2={RIGHT}
                      y1={y}
                      y2={y}
                    />
                    <text
                      className="fill-slate-500 text-[11px] dark:fill-neutral-400"
                      textAnchor="end"
                      x={LEFT - 8}
                      y={y + 4}
                    >
                      {new Intl.NumberFormat('en-US', {
                        notation: tick >= 1000 ? 'compact' : 'standard',
                        maximumFractionDigits: 1,
                      }).format(tick)}
                    </text>
                  </g>
                );
              })}

              <line
                className="stroke-slate-300 dark:stroke-neutral-700"
                strokeWidth="1"
                x1={LEFT}
                x2={RIGHT}
                y1={BASELINE}
                y2={BASELINE}
              />

              {days.map((day, index) => {
                const center = LEFT + xStep * (index + 0.5);
                const height = day.value === 0
                  ? 0
                  : Math.max(3, (day.value / maxValue) * PLOT_HEIGHT);
                const top = BASELINE - height;
                const isPeak = peakIndex === index;

                return (
                  <g key={day.date}>
                    <text
                      className="fill-[#124067] text-[12px] font-semibold dark:fill-neutral-100"
                      textAnchor="middle"
                      x={center}
                      y={top - 9}
                    >
                      {day.value.toLocaleString('en-US')}
                    </text>
                    <rect
                      aria-label={`${formattedDate(day.date, 'long')}: ${formatVisits(day.value)}`}
                      className={isPeak ? 'fill-[#124067]' : 'fill-[#124067]/75'}
                      height={Math.max(height, 2)}
                      rx="7"
                      role="img"
                      width={barWidth}
                      x={center - barWidth / 2}
                      y={BASELINE - Math.max(height, 2)}
                    />
                    {isPeak && (
                      <rect
                        fill="#FBC256"
                        height={Math.min(8, height)}
                        rx="4"
                        width={barWidth}
                        x={center - barWidth / 2}
                        y={top}
                      />
                    )}
                    <text
                      className={`text-[12px] ${isPeak ? 'fill-[#124067] font-bold dark:fill-[#FBC256]' : 'fill-slate-600 dark:fill-neutral-400'}`}
                      textAnchor="middle"
                      x={center}
                      y="235"
                    >
                      {day.label}
                    </text>
                    <text
                      className={`text-[11px] ${isPeak ? 'fill-[#124067] font-bold dark:fill-[#FBC256]' : 'fill-slate-500 dark:fill-neutral-500'}`}
                      textAnchor="middle"
                      x={center}
                      y="253"
                    >
                      {day.dayOfMonth}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <table className="sr-only">
            <caption>Resort page views for the last 7 days</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                <th scope="col">Page views</th>
              </tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <tr key={day.date}>
                  <th scope="row">{formattedDate(day.date, 'long')}</th>
                  <td>{day.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
