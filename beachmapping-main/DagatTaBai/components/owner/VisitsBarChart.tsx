'use client';

import { useId, useMemo } from 'react';
import { ChartNoAxesColumnIncreasing } from 'lucide-react';

export interface VisitsBarPoint {
  date: string;
  label: string;
  dayOfMonth: number;
  value: number;
}

interface VisitsBarChartProps {
  title: string;
  data: VisitsBarPoint[] | null;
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

export function VisitsBarChart({ title, data }: VisitsBarChartProps) {
  const titleId = useId();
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

  return (
    <section aria-labelledby={titleId} className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            className="font-heading text-[length:var(--font-h2)] font-bold text-[#12355B]"
            id={titleId}
          >
            {title}
          </h2>
          <p className="mt-1 text-[length:var(--font-body)] text-[#4A5F78]">
            Resort page views over the last 7 days.
          </p>
        </div>
        {data === null ? (
          <span
            aria-hidden="true"
            className="h-8 w-40 animate-pulse rounded-full bg-[#F5F6F7]"
          />
        ) : (
          <div className="flex flex-wrap gap-2 text-[length:var(--font-label)]">
            <span className="rounded-full border border-[#E6E8EB] bg-[#F5F6F7] px-3 py-1.5 font-medium text-[#12355B]">
              {formatVisits(total)}
            </span>
            <span className="rounded-full border border-[#E6E8EB] bg-[#F5F6F7] px-3 py-1.5 font-medium text-[#12355B]">
              {average.toFixed(1)} / day
            </span>
            {peakDay && (
              <span className="rounded-full border border-[#E6E8EB] bg-[#F5F6F7] px-3 py-1.5 font-medium text-[#12355B]">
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
          className="w-full animate-pulse rounded-xl bg-[#F5F6F7]"
          style={{ aspectRatio: '700 / 280' }}
        />
      ) : total === 0 ? (
        <div className="flex min-h-52 flex-col items-center justify-center rounded-xl bg-[#F5F6F7] px-5 py-7 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full border border-[#E6E8EB] bg-white text-[#12355B]">
            <ChartNoAxesColumnIncreasing aria-hidden="true" className="h-5 w-5" />
          </span>
          <p className="mt-4 text-[length:var(--font-body)] font-semibold text-[#12355B]">
            Your weekly views will appear here
          </p>
          <p className="mt-1 max-w-sm text-[length:var(--font-body)] leading-6 text-[#4A5F78]">
            Once visitors open your resort page, you can track daily activity here.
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
                      stroke="#E6E8EB"
                      strokeDasharray="4 5"
                      strokeWidth="1"
                      x1={LEFT}
                      x2={RIGHT}
                      y1={y}
                      y2={y}
                    />
                    <text
                      fill="#4A5F78"
                      className="text-[length:var(--font-label)]"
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
                stroke="#E6E8EB"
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
                      fill="#12355B"
                      className="text-[length:var(--font-label)] font-semibold"
                      textAnchor="middle"
                      x={center}
                      y={top - 9}
                    >
                      {day.value.toLocaleString('en-US')}
                    </text>
                    <rect
                      aria-label={`${formattedDate(day.date, 'long')}: ${formatVisits(day.value)}`}
                      fill="#12355B"
                      height={Math.max(height, 2)}
                      rx="7"
                      role="img"
                      width={barWidth}
                      x={center - barWidth / 2}
                      y={BASELINE - Math.max(height, 2)}
                    />
                    <text
                      fill={isPeak ? '#12355B' : '#4A5F78'}
                      className={`text-[length:var(--font-label)] ${isPeak ? 'font-bold' : ''}`}
                      textAnchor="middle"
                      x={center}
                      y="235"
                    >
                      {day.label}
                    </text>
                    <text
                      fill={isPeak ? '#12355B' : '#4A5F78'}
                      className={`text-[length:var(--font-label)] ${isPeak ? 'font-bold' : ''}`}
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
