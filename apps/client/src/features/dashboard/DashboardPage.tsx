import { Link } from 'react-router-dom';
import { ArrowUpRight, Eye, Globe, Plus, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { SiteAvatar } from '@/components/layout/Sidebar';
import { useDashboard, type DashboardItem } from '@/features/websites/api';
import { cn } from '@/lib/utils';
import { formatCompact, formatNumber } from '@/lib/format';
import { t } from '@/i18n';

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  const exact = formatNumber(value);
  const short = formatCompact(value);
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums tracking-tight" title={short === exact ? undefined : exact}>
        {short}
      </dd>
    </div>
  );
}

function LivePill({ count }: { count: number }) {
  const live = count > 0;
  return (
    <span
      title={t('dashboard.liveLabel', { count })}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold tabular-nums',
        live ? 'bg-success/15 text-foreground' : 'bg-muted text-muted-foreground',
      )}
    >
      <span className="relative flex h-2 w-2" aria-hidden="true">
        {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />}
        <span className={cn('relative inline-flex h-2 w-2 rounded-full', live ? 'bg-success' : 'bg-muted-foreground/60')} />
      </span>
      <span className="sr-only">{t('dashboard.liveLabel', { count })}</span>
      <span aria-hidden="true">{t('dashboard.live', { count })}</span>
    </span>
  );
}

function SiteTile({ item, index }: { item: DashboardItem; index: number }) {
  const { website: w } = item;
  const nameId = `site-tile-${w.id}`;
  return (
    <li className="animate-enter" style={{ ['--i' as string]: index }}>
      <Link
        to={`/websites/${w.id}`}
        aria-labelledby={nameId}
        className="glass group flex h-full flex-col gap-5 rounded-xl p-5 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-glass-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0"
      >
        <div className="flex items-start gap-3">
          <SiteAvatar name={w.name} className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <p id={nameId} className="truncate font-semibold">
              {w.name}
            </p>
            <p className="truncate text-sm text-muted-foreground">{w.domain}</p>
          </div>
          <ArrowUpRight
            className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary"
            aria-hidden="true"
          />
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <Stat icon={Users} label={t('dashboard.visitors')} value={item.visitors24h} />
          <Stat icon={Eye} label={t('dashboard.pageviews')} value={item.pageviews24h} />
        </dl>
        <div className="mt-auto flex items-center justify-between gap-2">
          <LivePill count={item.activeVisitors} />
          <Badge variant={w.role === 'OWNER' ? 'secondary' : 'outline'}>{t(`websites.role.${w.role}`)}</Badge>
        </div>
      </Link>
    </li>
  );
}

function AddTile({ index }: { index: number }) {
  return (
    <li className="animate-enter" style={{ ['--i' as string]: index }}>
      <Link
        to="/websites/new"
        className="group flex h-full min-h-[12rem] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary/35 bg-primary/[0.04] p-5 text-center transition-colors duration-200 hover:border-primary/70 hover:bg-primary/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/30 transition-transform duration-200 group-hover:scale-105 motion-reduce:group-hover:scale-100"
        >
          <Plus className="h-6 w-6" />
        </span>
        <span className="font-semibold">{t('websites.add')}</span>
        <span className="text-sm text-muted-foreground">{t('dashboard.addTile.body')}</span>
      </Link>
    </li>
  );
}

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useDashboard();
  return (
    <>
      <PageHeader title={t('dashboard.title')} description={t('dashboard.subtitle')} />
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label={t('common.loading')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState title={t('dashboard.error.title')} error={error} onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <EmptyState
          icon={<Globe aria-hidden="true" />}
          title={t('dashboard.empty.title')}
          description={t('dashboard.empty.body')}
          action={
            <Button asChild>
              <Link to="/websites/new">
                <Plus aria-hidden="true" /> {t('websites.add')}
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((item, i) => (
            <SiteTile key={item.website.id} item={item} index={i} />
          ))}
          <AddTile index={data.length} />
        </ul>
      )}
    </>
  );
}
