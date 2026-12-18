import { Link } from 'react-router-dom';
import { Eye, Globe, Plus, Radio, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { useDashboard, type DashboardItem } from '@/features/websites/api';
import { t } from '@/i18n';

const nf = new Intl.NumberFormat('en-US');

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">{nf.format(value)}</dd>
    </div>
  );
}

function SiteCard({ item }: { item: DashboardItem }) {
  const { website: w } = item;
  return (
    <Card className="transition-colors hover:border-primary/50">
      <Link
        to={`/websites/${w.id}`}
        aria-label={t('dashboard.viewSite', { name: w.name })}
        className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <CardHeader className="flex-row items-start justify-between space-y-0 pb-4">
          <div className="min-w-0">
            <CardTitle className="truncate text-base">{w.name}</CardTitle>
            <p className="truncate text-sm text-muted-foreground">{w.domain}</p>
          </div>
          <Badge variant={w.role === 'OWNER' ? 'default' : 'secondary'}>{t(`websites.role.${w.role}`)}</Badge>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-3 gap-2">
            <Stat icon={Users} label={t('dashboard.visitors')} value={item.visitors24h} />
            <Stat icon={Eye} label={t('dashboard.pageviews')} value={item.pageviews24h} />
            <Stat icon={Radio} label={t('dashboard.active')} value={item.activeVisitors} />
          </dl>
        </CardContent>
      </Link>
    </Card>
  );
}

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useDashboard();
  return (
    <>
      <PageHeader title={t('dashboard.title')} description={t('dashboard.subtitle')} />
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label={t('common.loading')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 w-full" />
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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((item) => (
            <SiteCard key={item.website.id} item={item} />
          ))}
        </div>
      )}
    </>
  );
}
