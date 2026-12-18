import { Link } from 'react-router-dom';
import { Globe, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { SiteAvatar } from '@/components/layout/Sidebar';
import { useWebsites } from './api';
import { t } from '@/i18n';

export function WebsitesListPage() {
  const { data, isLoading, isError, error, refetch } = useWebsites();

  const addButton = (
    <Button asChild>
      <Link to="/websites/new">
        <Plus aria-hidden="true" /> {t('websites.add')}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title={t('websites.title')} description={t('websites.subtitle')} actions={data?.length ? addButton : undefined} />
      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label={t('common.loading')}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState title={t('websites.error.title')} error={error} onRetry={() => void refetch()} />
      ) : !data?.length ? (
        <EmptyState icon={<Globe aria-hidden="true" />} title={t('websites.empty.title')} description={t('websites.empty.body')} action={addButton} />
      ) : (
        <ul className="space-y-3">
          {data.map((w, i) => (
            <li key={w.id} className="animate-enter" style={{ ['--i' as string]: i }}>
              <Card className="transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-glass-lg">
                <Link
                  to={`/websites/${w.id}`}
                  className="flex min-h-16 items-center gap-4 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <SiteAvatar name={w.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{w.name}</p>
                    <p className="truncate text-sm text-muted-foreground">{w.domain}</p>
                  </div>
                  <Badge variant={w.role === 'OWNER' ? 'default' : 'secondary'}>{t(`websites.role.${w.role}`)}</Badge>
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
