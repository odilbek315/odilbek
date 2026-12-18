import { useId } from 'react';
import { Activity, Clock, Eye, MousePointerClick, Users, type LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { formatDuration, formatNumber, formatPercent } from '@/lib/format';
import type { Overview } from '@/features/analytics/api';
import { t } from '@/i18n';

export type ChartMetric = 'visitors' | 'visits' | 'pageviews';

interface Item {
  label: string;
  value: string;
  icon: LucideIcon;
  metric?: ChartMetric;
}

interface Props {
  data?: Overview;
  loading?: boolean;
  /** Metric currently shown in the traffic chart; the matching card is highlighted. */
  selected?: ChartMetric;
  /** When set, Visitors / Visits / Pageviews cards become toggle buttons that pick the chart metric. */
  onSelect?: (metric: ChartMetric) => void;
}

const grid = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5';

export function StatCards({ data, loading, selected, onSelect }: Props) {
  const baseId = useId();
  if (loading || !data) {
    return (
      <div role="status" aria-label={t('stats.group')} aria-busy="true" className={grid}>
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[6.5rem] w-full rounded-xl" />
        ))}
      </div>
    );
  }
  const items: Item[] = [
    { label: t('stats.visitors'), value: formatNumber(data.visitors), icon: Users, metric: 'visitors' },
    { label: t('stats.visits'), value: formatNumber(data.visits), icon: MousePointerClick, metric: 'visits' },
    { label: t('stats.pageviews'), value: formatNumber(data.pageviews), icon: Eye, metric: 'pageviews' },
    { label: t('stats.bounceRate'), value: formatPercent(data.bounceRate), icon: Activity },
    { label: t('stats.avgDuration'), value: formatDuration(data.avgDuration), icon: Clock },
  ];
  return (
    <dl aria-label={t('stats.group')} className={grid}>
      {items.map((i, index) => {
        const selectable = !!onSelect && !!i.metric;
        const active = selectable && selected === i.metric;
        const Icon = i.icon;
        const valueId = `${baseId}-value-${index}`;
        return (
          <div
            key={i.label}
            style={{ ['--i' as string]: index }}
            className={cn(
              'glass animate-enter relative flex min-w-0 flex-col rounded-xl p-4 text-card-foreground transition-[box-shadow,transform,border-color] duration-200',
              selectable && 'hover:-translate-y-0.5 hover:shadow-glass-lg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              active && 'border-primary/60 ring-1 ring-primary/40 dark:border-primary/50',
              // Five cards on a two-column phone grid: let the last one span the row.
              index === items.length - 1 && 'col-span-2 sm:col-span-1',
            )}
          >
            {/* Labels may wrap to two lines (longer in some languages); values stay bottom-aligned across a row. */}
            <dt className="flex items-start gap-2 text-xs font-medium text-muted-foreground">
              <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
              {selectable ? (
                // Stretched toggle: the ::after covers the whole card so the card is the hit area.
                <button
                  type="button"
                  aria-pressed={active}
                  aria-describedby={valueId}
                  onClick={() => onSelect?.(i.metric as ChartMetric)}
                  className="line-clamp-2 break-words text-left after:absolute after:inset-0 after:cursor-pointer after:rounded-xl focus-visible:outline-none"
                >
                  {i.label}
                </button>
              ) : (
                <span className="line-clamp-2 break-words">{i.label}</span>
              )}
            </dt>
            <dd id={valueId} className="mt-auto truncate pt-2 text-2xl font-bold tabular-nums tracking-tight">{i.value}</dd>
            {active && <span aria-hidden="true" className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary" />}
          </div>
        );
      })}
    </dl>
  );
}
