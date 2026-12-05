'use client';

import { Copy, Waves } from 'lucide-react';

export interface AnalyticsPoint {
  date: string;
  visitors: number;
}

function safeFormatDate(dateStr: string, options: Intl.DateTimeFormatOptions, fallback: string = 'N/A'): string {
  try {
    if (!dateStr) return fallback;
    const d = new Date(`${dateStr}T12:00:00`);
    if (Number.isNaN(d.getTime())) return fallback;
    return new Intl.DateTimeFormat('en', options).format(d);
  } catch {
    return fallback;
  }
}

export function AnalyticsBarChart({
  title,
  points,
  pageUrl,
}: {
  title: string;
  points: AnalyticsPoint[];
  pageUrl?: string;
}) {
  const peak = Math.max(1, ...points.map((point) => point.visitors));
  const total = points.reduce((sum, point) => sum + point.visitors, 0);
  const avg = total / Math.max(1, points.length);

  // Find peak day
  const peakPoint = points.reduce(
    (max, p) => (p.visitors > max.visitors ? p : max),
    points[0] || { date: '', visitors: 0 }
  );

  const peakDayName = peakPoint?.date
    ? safeFormatDate(peakPoint.date, { month: 'short', day: 'numeric' })
    : 'N/A';

  if (total === 0) {
    return (
      <section aria-label={`${title}: no visits yet`} className="space-y-5">
        <h3 className="ui-card-title">{title}</h3>
        <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] px-5 text-center">
          <Waves className="mb-3 h-8 w-8 text-[var(--color-title)]" aria-hidden="true" />
          <p className="ui-card-body font-medium text-[var(--color-title)]">No visits yet. Share your page link to get visitors.</p>
          {pageUrl && (
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(pageUrl)}
              className="mt-4 btn-secondary"
            >
              <Copy className="h-4 w-4" aria-hidden="true" /> Copy page link
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={title} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)]">
            <Waves className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h3 className="ui-card-title">
              {title}
            </h3>
            <p className="ui-card-body mt-0.5">
              Daily visitor activity.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[length:var(--font-card-body)]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-title)]">
            {total.toLocaleString()} visits
          </span>
          <span className="text-[var(--color-text-secondary)]">Avg. {avg.toFixed(1)} / day</span>
          <span className="text-[var(--color-text-secondary)]">Peak: {peakDayName}</span>
        </div>
      </div>

      <div className="relative border-b border-[var(--color-border)] pb-2 pt-6">
        <div className="absolute inset-0 top-6 bottom-10 flex flex-col justify-between pointer-events-none">
          <div className="border-b border-[var(--color-border)] w-full opacity-50" />
          <div className="border-b border-[var(--color-border)] w-full opacity-50" />
          <div className="border-b border-[var(--color-border)] w-full" />
        </div>

        <ol
          className="relative grid h-56 grid-cols-7 items-end gap-2 sm:gap-3 px-4"
          aria-label="Daily visitor counts"
        >
          {points.map((point) => {
            const label = safeFormatDate(point.date, { weekday: 'short' }, 'Day');
            const formattedDate = safeFormatDate(point.date, { month: 'short', day: 'numeric' }, point.date);
            const height = point.visitors === 0 ? 4 : Math.max(12, (point.visitors / peak) * 100);
            const isPeak = point.visitors === peak;

            return (
              <li
                key={point.date}
                tabIndex={0}
                className="group relative flex h-full min-w-0 flex-col items-center justify-end gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--field-focus)]"
              >
                <span className="pointer-events-none absolute -top-6 rounded-md bg-[var(--color-title)] px-2 py-1 text-[10px] tabular-nums font-bold text-[var(--color-bg)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  {point.visitors}
                </span>

                <div
                  className={`w-full max-w-14 rounded-t-lg transition-colors duration-200 ${
                    isPeak
                      ? 'bg-[var(--color-navy)] dark:bg-[var(--color-gold)]'
                      : 'bg-[var(--color-navy)]/65 dark:bg-[var(--color-peach)]/75'
                  }`}
                  style={{ height: `${height}%` }}
                  role="img"
                  aria-label={`${label}: ${point.visitors} visitors`}
                />

                <div className="text-center pt-1.5">
                  <span className="block text-[length:var(--font-feedback)] font-medium text-[var(--color-text-secondary)]">
                    {formattedDate}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
