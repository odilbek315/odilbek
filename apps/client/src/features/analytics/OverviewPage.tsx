import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { StatCards, type ChartMetric } from '@/components/stats/StatCards';
import { TrafficChart } from '@/components/charts/TrafficChart';
import { BreakdownTable } from '@/components/stats/BreakdownTable';
import { ErrorState } from '@/components/common/states';
import { useWebsite } from '@/features/websites/api';
import { usePeriod } from '@/lib/period';
import { t } from '@/i18n';
import {
  analyticsKeys,
  downloadReport,
  useAnalytics,
  type Countries,
  type NamedRow,
  type Overview,
  type PageRow,
  type Realtime,
  type SourceRow,
  type Timeseries,
} from './api';
import { AnalyticsHeader } from './AnalyticsHeader';
import { OnboardingCard } from './OnboardingCard';
import { realtimeQueryOptions } from './RealtimeBadge';
import { countryRows, namedRows, pageRows, sourceRows } from './rows';

const PANEL_LIMIT = 5;

/**
 * The onboarding card replaces the empty dashboard when the selected period has no data AND nobody is online.
 * Both queries must have loaded; while either is pending the regular (skeleton) layout is shown.
 */
export function shouldShowOnboarding(overview: Overview | undefined, realtime: Realtime | undefined): boolean {
  if (!overview || !realtime) return false;
  return overview.visitors === 0 && overview.visits === 0 && overview.pageviews === 0 && realtime.activeVisitors === 0;
}

function Panel({ title, to, index, children }: { title: string; to: string; index: number; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      style={{ ['--i' as string]: index }}
      className="glass animate-enter min-w-0 rounded-xl p-4 text-card-foreground sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <Link
          to={to}
          className="-mr-2 inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
        >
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
  const [metric, setMetric] = useState<ChartMetric>('visitors');
  const queryClient = useQueryClient();

  const overview = useAnalytics<Overview>(id, 'overview', period);
  const series = useAnalytics<Timeseries>(id, 'timeseries', period);
  const pages = useAnalytics<PageRow[]>(id, 'pages', period, PANEL_LIMIT);
  const sources = useAnalytics<SourceRow[]>(id, 'sources', period, PANEL_LIMIT);
  const countries = useAnalytics<Countries>(id, 'countries', period, PANEL_LIMIT);
  const devices = useAnalytics<NamedRow[]>(id, 'devices', period, PANEL_LIMIT);
  const browsers = useAnalytics<NamedRow[]>(id, 'browsers', period, PANEL_LIMIT);
  // Same query (and cache entry) as the top-bar badge: keeps polling while the onboarding card is up.
  const realtime = useQuery(realtimeQueryOptions(id));
  const onboarding = shouldShowOnboarding(overview.data, realtime.data);

  // First visit arrived while onboarding: refresh the period stats so the dashboard fills in right away.
  const wasOnboarding = useRef(false);
  useEffect(() => {
    if (wasOnboarding.current && !onboarding) {
      void queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] === analyticsKeys.all(id)[0] && q.queryKey[1] === id && q.queryKey[2] !== 'realtime',
      });
    }
    wasOnboarding.current = onboarding;
  }, [onboarding, id, queryClient]);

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
        title={t('nav.overview')}
        domain={website?.domain}
        extra={
          <Button variant="outline" onClick={() => void onExport()} disabled={exporting}>
            <Download aria-hidden="true" />
            {exporting ? t('overview.exporting') : t('overview.export')}
          </Button>
        }
      />
      {onboarding ? (
        <OnboardingCard websiteId={id} />
      ) : (
      <div className="space-y-6">
        {overview.isError ? (
          <ErrorState title={t('analytics.error.title')} error={overview.error} onRetry={() => void overview.refetch()} />
        ) : (
          <StatCards data={overview.data} loading={overview.isLoading} selected={metric} onSelect={setMetric} />
        )}
        <TrafficChart data={series.data} metric={metric} loading={series.isLoading} error={series.error} onRetry={() => void series.refetch()} />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Panel index={3} title={t('overview.topPages')} to={`${base}/pages${search}`}>
            <BreakdownTable
              label={t('table.page')}
              valueLabel={t('table.visitors')}
              rows={pages.data && pageRows(pages.data)}
              loading={pages.isLoading}
              error={pages.error}
              onRetry={() => void pages.refetch()}
            />
          </Panel>
          <Panel index={4} title={t('overview.sources')} to={`${base}/sources${search}`}>
            <BreakdownTable
              label={t('table.source')}
              valueLabel={t('table.visitors')}
              rows={sources.data && sourceRows(sources.data)}
              loading={sources.isLoading}
              error={sources.error}
              onRetry={() => void sources.refetch()}
            />
          </Panel>
          <Panel index={5} title={t('overview.countries')} to={`${base}/geography${search}`}>
            {countries.data && !countries.data.geoipEnabled ? (
              <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{t('geo.disabledTitle')}</p>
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
          <Panel index={6} title={t('overview.devices')} to={`${base}/technology${search}`}>
            <BreakdownTable
              label={t('table.device')}
              valueLabel={t('table.visitors')}
              rows={devices.data && namedRows(devices.data)}
              loading={devices.isLoading}
              error={devices.error}
              onRetry={() => void devices.refetch()}
            />
          </Panel>
          <Panel index={7} title={t('overview.browsers')} to={`${base}/technology${search}`}>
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
      )}
    </>
  );
}
