import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Download, Info } from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { StatCards, type ChartMetric } from '@/components/stats/StatCards';
import { TrafficChart } from '@/components/charts/TrafficChart';
import { BreakdownTable } from '@/components/stats/BreakdownTable';
import { ErrorState } from '@/components/common/states';
import { useWebsite } from '@/features/websites/api';
import { MAX_RANGE_DAYS, usePeriod, type Period } from '@/lib/period';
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
import { countryRows, deviceRows, namedRows, pageRows, sourceRows } from './rows';

const PANEL_LIMIT = 5;

const DAY_MS = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Custom period covering the site's whole life as far as the API allows: from the creation day (UTC),
 * capped at MAX_RANGE_DAYS back from today, and never later than today.
 */
export function lifetimeRange(createdAt: string, now: Date = new Date()): Period {
  const today = isoDay(now.getTime());
  const earliest = isoDay(now.getTime() - (MAX_RANGE_DAYS - 1) * DAY_MS);
  const created = isoDay(Date.parse(createdAt));
  const from = created < earliest ? earliest : created > today ? today : created;
  return { period: 'custom', from, to: today };
}

/**
 * The onboarding card replaces the dashboard only for a site that has never received data (`lifetime` is the
 * overview over `lifetimeRange`) while nobody is online. Both queries must have loaded; until then the
 * regular (skeleton) layout is shown.
 */
export function shouldShowOnboarding(lifetime: Overview | undefined, realtime: Realtime | undefined): boolean {
  if (!lifetime || !realtime) return false;
  return lifetime.visitors === 0 && lifetime.visits === 0 && lifetime.pageviews === 0 && realtime.activeVisitors === 0;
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
  // Has this site ever received data? One extra overview query over its lifetime (existing API, custom range).
  const createdAt = website?.createdAt;
  const lifetimePeriod = useMemo(() => (createdAt ? lifetimeRange(createdAt) : { period: 'custom' as const }), [createdAt]);
  const lifetime = useAnalytics<Overview>(id, 'overview', lifetimePeriod, undefined, { enabled: !!createdAt });
  // Same query (and cache entry) as the top-bar badge: keeps polling while the onboarding card is up.
  const realtime = useQuery(realtimeQueryOptions(id));
  const onboarding = shouldShowOnboarding(lifetime.data, realtime.data);
  const quietPeriod = !onboarding && !!overview.data && overview.data.pageviews === 0 && overview.data.visitors === 0;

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
        {quietPeriod && (
          <p className="glass-flat flex items-center gap-2 rounded-lg px-4 py-3 text-sm text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            {t('overview.quietPeriod')}
          </p>
        )}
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
              rows={devices.data && deviceRows(devices.data)}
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
