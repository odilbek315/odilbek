import { useParams } from 'react-router-dom';
import { Globe2 } from 'lucide-react';
import { BreakdownTable } from '@/components/stats/BreakdownTable';
import { EmptyState } from '@/components/common/states';
import { useWebsite } from '@/features/websites/api';
import { usePeriod } from '@/lib/period';
import { t } from '@/i18n';
import { useAnalytics, type Countries } from './api';
import { AnalyticsHeader } from './AnalyticsHeader';
import { countryRows } from './rows';

export function GeographyPage() {
  const id = useParams().websiteId as string;
  const { data: website } = useWebsite(id);
  const [period] = usePeriod();
  const q = useAnalytics<Countries>(id, 'countries', period, 100);
  return (
    <>
      <AnalyticsHeader websiteId={id} title={t('nav.geography')} domain={website?.domain} />
      {q.data && !q.data.geoipEnabled ? (
        <EmptyState icon={<Globe2 aria-hidden="true" />} title={t('geo.disabledTitle')} description={t('geo.disabledBody')} />
      ) : (
        <BreakdownTable
          label={t('table.country')}
          valueLabel={t('table.visitors')}
          rows={q.data && countryRows(q.data)}
          loading={q.isLoading}
          error={q.error}
          onRetry={() => void q.refetch()}
        />
      )}
    </>
  );
}
