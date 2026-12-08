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
      <section aria-label={`${title}: no visits yet`} className="ui-card p-5 sm:p-6 space-y-5">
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

  const midTick = Math.round(peak / 2);

  return (
    <section aria-label={title} className="ui-card p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)]">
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
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-title)] tabular-nums">
            {total.toLocaleString()} visits
          </span>
          <span className="text-[var(--color-text-secondary)] tabular-nums">Avg. {avg.toFixed(1)} / day</span>
          <span className="text-[var(--color-text-secondary)]">Peak: {peakDayName}</span>
        </div>
      </div>

      <div className="flex items-stretch gap-3">
        {/* Y-axis ticks aligned to the h-48 plotting area */}
        <div
          aria-hidden="true"
          className="hidden sm:flex mt-6 h-48 flex-col justify-between text-right text-[11px] font-medium tabular-nums text-[var(--color-text-secondary)] select-none min-w-[2.25rem]"
        >
          <span className="-translate-y-1.5">{peak.toLocaleString()}</span>
          <span>{midTick.toLocaleString()}</span>
          <span className="translate-y-1.5">0</span>
        </div>

        {/* Plot area + X-axis labels */}
        <div className="min-w-0 flex-1">
          <div className="pt-6">
            <div className="relative h-48 border-b border-[var(--color-border)]">
              {/* Horizontal grid lines */}
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                <div className="w-full border-t border-dashed border-[var(--color-border)] opacity-70" />
                <div className="w-full border-t border-dashed border-[var(--color-border)] opacity-70" />
                <div className="w-full border-t border-transparent" />
              </div>

              <ol
                className="relative grid h-full grid-cols-7 items-end gap-2 sm:gap-3 px-1 sm:px-3"
                aria-label="Daily visitor counts"
              >
                {points.map((point) => {
                  const label = safeFormatDate(point.date, { weekday: 'short' }, 'Day');
                  const heightPercent =
                    point.visitors === 0 ? 0 : Math.max(8, (point.visitors / peak) * 100);
                  const isPeak = point.visitors === peak && point.visitors > 0;

                  return (
                    <li
                      key={point.date}
                      tabIndex={0}
                      className="group flex h-full min-w-0 flex-col items-center justify-end rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--field-focus)]"
                    >
                      <div
                        className={`relative w-full max-w-[3.25rem] rounded-t-lg transition-colors duration-200 ${
                          isPeak
                            ? 'bg-brand-navy-500 dark:bg-brand-sun-500'
                            : point.visitors > 0
                              ? 'bg-brand-navy-500/70 hover:bg-brand-navy-500 dark:bg-brand-sun-400/75 dark:hover:bg-brand-sun-400'
                              : 'bg-brand-navy-500/20 dark:bg-brand-sun-400/25'
                        }`}
                        style={{
                          height: `${heightPercent}%`,
                          minHeight: point.visitors === 0 ? '4px' : '12px',
                        }}
                        role="img"
                        aria-label={`${label}: ${point.visitors} visitors`}
                      >
                        <span
                          className={`pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap text-[11px] tabular-nums leading-none transition-colors ${
                            isPeak
                              ? 'font-bold text-[var(--color-title)]'
                              : point.visitors > 0
                                ? 'font-semibold text-[var(--color-text)]'
                                : 'font-medium text-[var(--color-text-secondary)] opacity-75'
                          }`}
                        >
                          {point.visitors.toLocaleString()}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* X-axis dates */}
          <div className="grid grid-cols-7 gap-2 sm:gap-3 px-1 sm:px-3 pt-2.5 text-center">
            {points.map((point) => {
              const formattedDate = safeFormatDate(point.date, { month: 'short', day: 'numeric' }, point.date);
              const isPeak = point.visitors === peak && point.visitors > 0;
              return (
                <span
                  key={point.date}
                  className={`block truncate text-[length:var(--font-feedback)] ${
                    isPeak
                      ? 'font-semibold text-[var(--color-title)]'
                      : 'font-medium text-[var(--color-text-secondary)]'
                  }`}
                >
                  {formattedDate}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
