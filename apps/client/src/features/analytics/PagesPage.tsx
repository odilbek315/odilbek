import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { BreakdownTable } from '@/components/stats/BreakdownTable';
import { Tabs } from '@/components/common/Tabs';
import { useWebsite } from '@/features/websites/api';
import { usePeriod } from '@/lib/period';
import { t } from '@/i18n';
import { useAnalytics, type Endpoint, type PageRow } from './api';
import { AnalyticsHeader } from './AnalyticsHeader';
import { pageRows } from './rows';

type Tab = 'top' | 'entry' | 'exit';
const ENDPOINT: Record<Tab, Endpoint> = { top: 'pages', entry: 'entry-pages', exit: 'exit-pages' };

export function PagesPage() {
  const id = useParams().websiteId as string;
  const { data: website } = useWebsite(id);
  const [period] = usePeriod();
  const [tab, setTab] = useState<Tab>('top');
  const q = useAnalytics<PageRow[]>(id, ENDPOINT[tab], period, 100);
  return (
    <>
      <AnalyticsHeader websiteId={id} title={t('nav.pages')} domain={website?.domain} />
      <Tabs
        label={t('pages.tabs')}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'top', label: t('pages.top') },
          { key: 'entry', label: t('pages.entry') },
          { key: 'exit', label: t('pages.exit') },
        ]}
      >
        <BreakdownTable
          label={t('table.page')}
          valueLabel={t('table.visitors')}
          secondaryLabel={t('table.pageviews')}
          rows={q.data && pageRows(q.data)}
          loading={q.isLoading}
          error={q.error}
          onRetry={() => void q.refetch()}
        />
      </Tabs>
    </>
  );
}
