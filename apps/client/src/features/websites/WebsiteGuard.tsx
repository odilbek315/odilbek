import { Link, Outlet, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { ErrorState } from '@/components/common/states';
import { useWebsite } from './api';
import { t } from '@/i18n';

/**
 * Layout route for /websites/:websiteId/*. Loads the website once (shared via TanStack Query cache,
 * read it anywhere with `useWebsite(id)`), shows loading/error/404 states, then renders the child route.
 */
export function WebsiteGuard() {
  const { websiteId } = useParams();
  const { data, isLoading, isError, error, refetch } = useWebsite(websiteId);

  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label={t('common.loading')}>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (isError || !data) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="space-y-4">
        <ErrorState
          title={notFound ? t('common.error.notFound') : t('settings.error.title')}
          error={error}
          onRetry={notFound ? undefined : () => void refetch()}
        />
        <div className="text-center">
          <Button asChild variant="outline">
            <Link to="/websites">{t('websites.backToList')}</Link>
          </Button>
        </div>
      </div>
    );
  }
  return <Outlet />;
}
