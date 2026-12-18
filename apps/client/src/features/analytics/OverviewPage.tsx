import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { StatCards } from '@/components/stats/StatCards';
import { TrafficChart } from '@/components/charts/TrafficChart';
import { BreakdownTable } from '@/components/stats/BreakdownTable';
import { ErrorState } from '@/components/common/states';
import { useWebsite } from '@/features/websites/api';
import { usePeriod } from '@/lib/period';
import { t } from '@/i18n';
import {
  downloadReport,
  useAnalytics,
  type Countries,
  type NamedRow,
  type Overview,
  type PageRow,
  type SourceRow,
  type Timeseries,
} from './api';
import { AnalyticsHeader } from './AnalyticsHeader';
import { countryRows, namedRows, pageRows, sourceRows } from './rows';

const PANEL_LIMIT = 5;

function Panel({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-lg border bg-card p-4 text-card-foreground">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <Link to={to} className="text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {t('table.viewAll')}
          <span className="sr-only"> {title}</span>
        </Link>
      </div>
      {children}
    </section>
  );
}

export function OverviewPage() {
  const { websiteId } = useParams();
  const id = websiteId as string;
  const { data: website } = useWebsite(id);
  const [period] = usePeriod();
  const { search } = useLocation();
  const [exporting, setExporting] = useState(false);

  const overview = useAnalytics<Overview>(id, 'overview', period);
  const series = useAnalytics<Timeseries>(id, 'timeseries', period);
  const pages = useAnalytics<PageRow[]>(id, 'pages', period, PANEL_LIMIT);
  const sources = useAnalytics<SourceRow[]>(id, 'sources', period, PANEL_LIMIT);
  const countries = useAnalytics<Countries>(id, 'countries', period, PANEL_LIMIT);
  const devices = useAnalytics<NamedRow[]>(id, 'devices', period, PANEL_LIMIT);
  const browsers = useAnalytics<NamedRow[]>(id, 'browsers', period, PANEL_LIMIT);

  async function onExport() {
    setExporting(true);
    try {
      await downloadReport(id, period);
    } catch {
      toast.error(t('overview.exportFailed'));
    } finally {
      setExporting(false);
    }
  }

  const base = `/websites/${id}`;
  return (
    <>
      <AnalyticsHeader
        websiteId={id}
        title={t('nav.overview')}
        domain={website?.domain}
        extra={
          <Button variant="outline" onClick={() => void onExport()} disabled={exporting}>
            <Download aria-hidden="true" />
            {exporting ? t('overview.exporting') : t('overview.export')}
          </Button>
        }
      />
      <div className="space-y-6">
        {overview.isError ? (
          <ErrorState title={t('analytics.error.title')} error={overview.error} onRetry={() => void overview.refetch()} />
        ) : (
          <StatCards data={overview.data} loading={overview.isLoading} />
        )}
        <TrafficChart data={series.data} loading={series.isLoading} error={series.error} onRetry={() => void series.refetch()} />
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={t('overview.topPages')} to={`${base}/pages${search}`}>
            <BreakdownTable
              label={t('table.page')}
              valueLabel={t('table.visitors')}
              rows={pages.data && pageRows(pages.data)}
              loading={pages.isLoading}
              error={pages.error}
              onRetry={() => void pages.refetch()}
            />
          </Panel>
          <Panel title={t('overview.sources')} to={`${base}/sources${search}`}>
            <BreakdownTable
              label={t('table.source')}
              valueLabel={t('table.visitors')}
              rows={sources.data && sourceRows(sources.data)}
              loading={sources.isLoading}
              error={sources.error}
              onRetry={() => void sources.refetch()}
            />
          </Panel>
          <Panel title={t('overview.countries')} to={`${base}/geography${search}`}>
            {countries.data && !countries.data.geoipEnabled ? (
              <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{t('geo.disabledTitle')}</p>
            ) : (
              <BreakdownTable
                label={t('table.country')}
                valueLabel={t('table.visitors')}
                rows={countries.data && countryRows(countries.data)}
                loading={countries.isLoading}
                error={countries.error}
                onRetry={() => void countries.refetch()}
              />
            )}
          </Panel>
          <Panel title={t('overview.devices')} to={`${base}/technology${search}`}>
            <BreakdownTable
              label={t('table.device')}
              valueLabel={t('table.visitors')}
              rows={devices.data && namedRows(devices.data)}
              loading={devices.isLoading}
              error={devices.error}
              onRetry={() => void devices.refetch()}
            />
          </Panel>
          <Panel title={t('overview.browsers')} to={`${base}/technology${search}`}>
            <BreakdownTable
              label={t('table.browser')}
              valueLabel={t('table.visitors')}
              rows={browsers.data && namedRows(browsers.data)}
              loading={browsers.isLoading}
              error={browsers.error}
              onRetry={() => void browsers.refetch()}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
