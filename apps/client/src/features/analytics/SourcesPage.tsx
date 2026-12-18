import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { BreakdownTable } from '@/components/stats/BreakdownTable';
import { Tabs } from '@/components/common/Tabs';
import { useWebsite } from '@/features/websites/api';
import { usePeriod } from '@/lib/period';
import { t } from '@/i18n';
import { useAnalytics, type CampaignRow, type SourceRow } from './api';
import { AnalyticsHeader } from './AnalyticsHeader';
import { campaignRows, sourceRows } from './rows';

type Tab = 'sources' | 'campaigns';

export function SourcesPage() {
  const id = useParams().websiteId as string;
  const { data: website } = useWebsite(id);
  const [period] = usePeriod();
  const [tab, setTab] = useState<Tab>('sources');
  const sources = useAnalytics<SourceRow[]>(id, 'sources', period, 100, { enabled: tab === 'sources' });
  const campaigns = useAnalytics<CampaignRow[]>(id, 'campaigns', period, 100, { enabled: tab === 'campaigns' });
  return (
    <>
      <AnalyticsHeader websiteId={id} title={t('nav.sources')} domain={website?.domain} />
      <Tabs
        label={t('sources.tabs')}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'sources', label: t('sources.sources') },
          { key: 'campaigns', label: t('sources.campaigns') },
        ]}
      >
        {tab === 'sources' ? (
          <BreakdownTable
            label={t('table.source')}
            valueLabel={t('table.visitors')}
            secondaryLabel={t('table.visits')}
            rows={sources.data && sourceRows(sources.data)}
            loading={sources.isLoading}
            error={sources.error}
            onRetry={() => void sources.refetch()}
          />
        ) : (
          <BreakdownTable
            label={t('table.campaign')}
            valueLabel={t('table.visitors')}
            rows={campaigns.data && campaignRows(campaigns.data)}
            loading={campaigns.isLoading}
            error={campaigns.error}
            onRetry={() => void campaigns.refetch()}
          />
        )}
      </Tabs>
    </>
  );
}
