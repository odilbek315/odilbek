import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { BreakdownTable } from '@/components/stats/BreakdownTable';
import { Tabs } from '@/components/common/Tabs';
import { useWebsite } from '@/features/websites/api';
import { usePeriod } from '@/lib/period';
import { t, type MessageKey } from '@/i18n';
import { useAnalytics, type Endpoint, type NamedRow } from './api';
import { AnalyticsHeader } from './AnalyticsHeader';
import { deviceRows, namedRows } from './rows';

type Tab = 'browsers' | 'os' | 'devices';
const ENDPOINT: Record<Tab, Endpoint> = { browsers: 'browsers', os: 'os', devices: 'devices' };
const COLUMN: Record<Tab, MessageKey> = { browsers: 'table.browser', os: 'table.os', devices: 'table.device' };

export function TechnologyPage() {
  const id = useParams().websiteId as string;
  const { data: website } = useWebsite(id);
  const [period] = usePeriod();
  const [tab, setTab] = useState<Tab>('browsers');
  const q = useAnalytics<NamedRow[]>(id, ENDPOINT[tab], period, 100);
  return (
    <>
      <AnalyticsHeader title={t('nav.technology')} domain={website?.domain} />
      <Tabs
        label={t('tech.tabs')}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'browsers', label: t('tech.browsers') },
          { key: 'os', label: t('tech.os') },
          { key: 'devices', label: t('tech.devices') },
        ]}
      >
        <BreakdownTable
          label={t(COLUMN[tab])}
          valueLabel={t('table.visitors')}
          rows={q.data && (tab === 'devices' ? deviceRows(q.data, true) : namedRows(q.data, true))}
          loading={q.isLoading}
          error={q.error}
          onRetry={() => void q.refetch()}
        />
      </Tabs>
    </>
  );
}
