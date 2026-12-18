import { Skeleton } from '@/components/ui/skeleton';
import { formatDuration, formatNumber, formatPercent } from '@/lib/format';
import type { Overview } from '@/features/analytics/api';
import { t } from '@/i18n';

export function StatCards({ data, loading }: { data?: Overview; loading?: boolean }) {
  const items: { label: string; value: string }[] = data
    ? [
        { label: t('stats.visitors'), value: formatNumber(data.visitors) },
        { label: t('stats.visits'), value: formatNumber(data.visits) },
        { label: t('stats.pageviews'), value: formatNumber(data.pageviews) },
        { label: t('stats.bounceRate'), value: formatPercent(data.bounceRate) },
        { label: t('stats.avgDuration'), value: formatDuration(data.avgDuration) },
      ]
    : [];
  const grid = 'grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5';
  if (loading || !data) {
    return (
      <div role="status" aria-label={t('stats.group')} aria-busy="true" className={grid}>
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-24 w-full" />
        ))}
      </div>
    );
  }
  return (
    <dl aria-label={t('stats.group')} className={grid}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0 rounded-lg border bg-card p-4 text-card-foreground">
          <dt className="truncate text-xs font-medium text-muted-foreground">{i.label}</dt>
          <dd className="mt-2 truncate text-2xl font-semibold tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
