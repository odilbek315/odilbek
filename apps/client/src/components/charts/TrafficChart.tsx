import { useId, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/common/states';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/format';
import type { Timeseries } from '@/features/analytics/api';
import { t } from '@/i18n';

type Metric = 'visitors' | 'pageviews';

const pad = (n: number) => String(n).padStart(2, '0');

/** Axis label: HH:00 for hourly buckets, "Mon DD" for daily ones (UTC, matching the server buckets). */
export function formatBucket(iso: string, interval: 'hour' | 'day'): string {
  const d = new Date(iso);
  if (interval === 'hour') return `${pad(d.getUTCHours())}:00`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function fullBucket(iso: string, interval: 'hour' | 'day'): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return interval === 'hour' ? `${day}, ${pad(d.getUTCHours())}:00 UTC` : day;
}

interface Props {
  data?: Timeseries;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

export function TrafficChart({ data, loading, error, onRetry }: Props) {
  const [metric, setMetric] = useState<Metric>('visitors');
  const titleId = useId();
  const metricLabel = metric === 'visitors' ? t('stats.visitors') : t('stats.pageviews');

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
  }, [data, metric, metricLabel]);

  const color = metric === 'visitors' ? 'hsl(var(--chart-1))' : 'hsl(var(--chart-2))';

  return (
    <section aria-labelledby={titleId} className="rounded-lg border bg-card p-4 text-card-foreground">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-base font-semibold">
          {t('chart.title')}
        </h2>
        <div role="group" aria-label={t('chart.metric')} className="inline-flex rounded-md border p-0.5">
          {(['visitors', 'pageviews'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={metric === m}
              onClick={() => setMetric(m)}
              className={cn(
                'rounded px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                metric === m ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m === 'visitors' ? t('stats.visitors') : t('stats.pageviews')}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" aria-label={t('common.loading')} />
      ) : error ? (
        <ErrorState title={t('analytics.error.title')} error={error} onRetry={onRetry} />
      ) : (
        <>
          <p className="sr-only">{summary}</p>
          {data?.interval === 'hour' && (
            <p aria-hidden="true" className="mb-1 text-xs text-muted-foreground">
              {t('chart.utcNote')}
            </p>
          )}
          <div className="h-64 w-full" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.points ?? []} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id={`${titleId}-fill`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="hsl(var(--chart-grid))" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v: string) => formatBucket(v, data?.interval ?? 'day')}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: 'hsl(var(--chart-grid))' }}
                  minTickGap={24}
                />
                <YAxis
                  allowDecimals={false}
                  width={40}
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ stroke: 'hsl(var(--muted-foreground))', strokeDasharray: '3 3' }}
                  contentStyle={{
                    background: 'hsl(var(--popover))',
                    color: 'hsl(var(--popover-foreground))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                  labelFormatter={(v) => fullBucket(String(v), data?.interval ?? 'day')}
                  formatter={(v) => [formatNumber(Number(v)), metricLabel]}
                />
                <Area
                  type="monotone"
                  dataKey={metric}
                  stroke={color}
                  strokeWidth={2}
                  fill={`url(#${titleId}-fill)`}
                  dot={false}
                  activeDot={{ r: 4 }}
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
