import { useId, useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/common/states';
import { formatCompact, formatDate, formatNumber } from '@/lib/format';
import type { ChartMetric } from '@/components/stats/StatCards';
import type { Timeseries } from '@/features/analytics/api';
import { getLocale, t, type MessageKey } from '@/i18n';

const pad = (n: number) => String(n).padStart(2, '0');

/** Axis label: HH:00 for hourly buckets, "Mon DD" (active locale) for daily ones (UTC, matching the server buckets). */
export function formatBucket(iso: string, interval: 'hour' | 'day'): string {
  const d = new Date(iso);
  if (interval === 'hour') return `${pad(d.getUTCHours())}:00`;
  return formatDate(d, { month: 'short', day: 'numeric' });
}

function fullBucket(iso: string, interval: 'hour' | 'day'): string {
  const d = new Date(iso);
  const day = formatDate(d, { month: 'short', day: 'numeric', year: 'numeric' });
  return interval === 'hour' ? `${day}, ${pad(d.getUTCHours())}:00 UTC` : day;
}

interface Props {
  data?: Timeseries;
  /** Metric to plot; picked via the selectable stat cards. */
  metric?: ChartMetric;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

const METRIC_LABEL: Record<ChartMetric, MessageKey> = {
  visitors: 'stats.visitors',
  visits: 'stats.visits',
  pageviews: 'stats.pageviews',
};

interface TooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: { value?: number | string }[];
  interval: 'hour' | 'day';
  metricLabel: string;
}

/** Glass tooltip (rendered by Recharts; the chart itself is aria-hidden, the sr-only summary carries the data). */
function GlassTooltip({ active, label, payload, interval, metricLabel }: TooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tooltip-surface rounded-lg px-3 py-2 text-sm">
      <p className="text-xs font-medium text-muted-foreground">{fullBucket(String(label), interval)}</p>
      <p className="mt-0.5 flex items-center gap-2 font-semibold">
        <span className="h-2 w-2 rounded-full bg-chart-1" aria-hidden="true" />
        <span className="tabular-nums">{formatNumber(Number(payload[0].value ?? 0))}</span>
        <span className="font-normal text-muted-foreground">{metricLabel}</span>
      </p>
    </div>
  );
}

export function TrafficChart({ data, metric = 'visitors', loading, error, onRetry }: Props) {
  const titleId = useId();
  const gradientId = `${titleId.replace(/:/g, '')}-fill`;
  const metricLabel = t(METRIC_LABEL[metric]);
  const interval = data?.interval ?? 'day';
  const locale = getLocale();

  const summary = useMemo(() => {
    if (!data || data.points.length === 0) return t('chart.summaryEmpty');
    const values = data.points.map((p) => p[metric]);
    const total = values.reduce((a, b) => a + b, 0);
    if (total === 0) return t('chart.summaryEmpty');
    const peakIdx = values.indexOf(Math.max(...values));
    return t('chart.summary', {
      metric: metricLabel,
      interval: t(data.interval === 'hour' ? 'chart.hour' : 'chart.day'),
      start: fullBucket(data.points[0].date, data.interval),
      end: fullBucket(data.points[data.points.length - 1].date, data.interval),
      total: formatNumber(total),
      peak: formatNumber(values[peakIdx]),
      peakDate: fullBucket(data.points[peakIdx].date, data.interval),
    });
    // locale: the summary's dates and numbers are formatted in it, so recompute on a language switch.
  }, [data, metric, metricLabel, locale]);

  const color = 'hsl(var(--chart-1))';

  return (
    <section aria-labelledby={titleId} className="glass animate-enter rounded-xl p-4 text-card-foreground sm:p-5" style={{ ['--i' as string]: 2 }}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="text-base font-semibold">
          {t('chart.title')}
          <span className="ml-2 text-sm font-medium text-muted-foreground">{metricLabel}</span>
        </h2>
        {data?.interval === 'hour' && (
          <p aria-hidden="true" className="text-xs text-muted-foreground">
            {t('chart.utcNote')}
          </p>
        )}
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full rounded-lg" aria-label={t('common.loading')} />
      ) : error ? (
        <ErrorState title={t('analytics.error.title')} error={error} onRetry={onRetry} />
      ) : (
        <>
          <p className="sr-only" aria-live="polite">
            {summary}
          </p>
          <div className="h-64 w-full sm:h-72" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.points ?? []} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.38} />
                    <stop offset="70%" stopColor={color} stopOpacity={0.08} />
                    <stop offset="100%" stopColor={color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="hsl(var(--chart-grid))" strokeDasharray="4 4" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => formatBucket(v, interval)}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  width={44}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  tickFormatter={(v: number) => formatCompact(v)}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ stroke: 'hsl(var(--primary) / 0.5)', strokeDasharray: '3 3' }}
                  content={<GlassTooltip interval={interval} metricLabel={metricLabel} />}
                />
                <Area
                  type="monotone"
                  dataKey={metric}
                  stroke={color}
                  strokeWidth={2.5}
                  fill={`url(#${gradientId})`}
                  dot={false}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--background))', fill: color }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}
