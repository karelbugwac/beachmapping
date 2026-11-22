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
        <h2 className="text-base font-bold text-brand-navy-500 dark:text-brand-teal-300">{title}</h2>
        <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 px-5 text-center dark:border-neutral-700">
          <Waves className="mb-3 h-8 w-8 text-brand-teal-500" />
          <p className="text-sm font-semibold text-slate-700 dark:text-neutral-200">No visits yet. Share your page link to get visitors.</p>
          {pageUrl && (
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(pageUrl)}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-navy-500 px-5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400"
            >
              <Copy className="h-4 w-4" /> Copy page link
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={title} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-teal-50 text-brand-teal-700 dark:bg-brand-teal-900/30 dark:text-brand-teal-300">
            <Waves className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-sans">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Daily visitor activity.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-neutral-300">
            {total.toLocaleString()} visits
          </span>
          <span className="text-slate-600 dark:text-neutral-400">Avg. {avg.toFixed(1)} / day</span>
          <span className="text-slate-600 dark:text-neutral-400">Peak: {peakDayName}</span>
        </div>
      </div>

      <div className="relative border-b border-slate-200 pb-2 pt-6 dark:border-neutral-800">
        <div className="absolute inset-0 top-6 bottom-10 flex flex-col justify-between pointer-events-none">
          <div className="border-b border-slate-200 dark:border-neutral-800 w-full" />
          <div className="border-b border-slate-200 dark:border-neutral-800 w-full" />
          <div className="border-b border-slate-300 dark:border-neutral-700 w-full" />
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
                className="group relative flex h-full min-w-0 flex-col items-center justify-end gap-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400"
              >
                <span className={`pointer-events-none absolute -top-6 rounded-md bg-brand-navy-700 px-2 py-1 text-[10px] tabular-nums font-bold text-white opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 ${
                  isPeak
                    ? ''
                    : ''
                }`}>
                  {point.visitors}
                </span>

                <div
                  className={`group w-full max-w-14 rounded-t-lg transition-all duration-200 hover:bg-brand-navy-600 focus-visible:bg-brand-navy-600 ${
                    isPeak
                      ? 'bg-brand-navy-700 dark:bg-brand-teal-500'
                      : 'bg-brand-navy-500/70 dark:bg-brand-teal-400/70'
                  }`}
                  style={{ height: `${height}%` }}
                  role="img"
                  aria-label={`${label}: ${point.visitors} visitors`}
                />

                <div className="text-center pt-1.5">
                  <span className="block text-[10px] font-bold text-slate-600 dark:text-neutral-400">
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
