import { DateRangePicker } from '@/components/common/DateRangePicker';
import { PageHeader } from '@/components/common/states';
import { usePeriod } from '@/lib/period';
import { RealtimeBadge } from './RealtimeBadge';
import type { ReactNode } from 'react';

/** Title + realtime badge + period selector shared by the website analytics pages. */
export function AnalyticsHeader({ websiteId, title, domain, extra }: { websiteId: string; title: string; domain?: string; extra?: ReactNode }) {
  const [period, setPeriod] = usePeriod();
  return (
    <>
      <PageHeader title={title} description={domain} actions={<RealtimeBadge websiteId={websiteId} />} />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <DateRangePicker value={period} onChange={setPeriod} />
        {extra}
      </div>
    </>
  );
}
