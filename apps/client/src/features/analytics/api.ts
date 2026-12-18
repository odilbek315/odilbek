import { useQuery } from '@tanstack/react-query';
import { ApiError, apiFetch, getAccessToken, refreshAccessToken } from '@/lib/api';
import { periodToApiQuery, type Period } from '@/lib/period';

export interface Overview {
  visitors: number;
  visits: number;
  pageviews: number;
  bounceRate: number | null;
  avgDuration: number | null;
}
export interface TimeseriesPoint {
  date: string;
  visitors: number;
  visits: number;
  pageviews: number;
}
export interface Timeseries {
  interval: 'hour' | 'day';
  points: TimeseriesPoint[];
}
export interface PageRow {
  path: string;
  visitors: number;
  pageviews: number;
}
export interface SourceRow {
  sourceType: string;
  sourceName: string | null;
  visitors: number;
  visits: number;
}
export interface CampaignRow {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  visitors: number;
}
export interface NamedRow {
  name: string;
  visitors: number;
  percentage: number;
}
export interface Countries {
  geoipEnabled: boolean;
  rows: { country: string; visitors: number }[];
}
export interface GoalStat {
  goalId: string;
  name: string;
  type: 'PAGEVIEW' | 'EVENT';
  conversions: number;
  conversionRate: number;
}
export interface Realtime {
  activeVisitors: number;
  pages: { path: string; visitors: number }[];
}

export type Endpoint =
  | 'overview'
  | 'timeseries'
  | 'pages'
  | 'entry-pages'
  | 'exit-pages'
  | 'sources'
  | 'campaigns'
  | 'browsers'
  | 'os'
  | 'devices'
  | 'countries'
  | 'goals';

export const analyticsKeys = {
  all: (websiteId: string) => ['analytics', websiteId] as const,
  endpoint: (websiteId: string, endpoint: Endpoint, query: string, limit?: number) =>
    ['analytics', websiteId, endpoint, query, limit ?? null] as const,
  realtime: (websiteId: string) => ['analytics', websiteId, 'realtime'] as const,
};

export function fetchRealtime(websiteId: string): Promise<Realtime> {
  return apiFetch<Realtime>(`/api/websites/${websiteId}/analytics/realtime`);
}

/** Generic period-scoped analytics query. `limit` applies to list endpoints. */
export function useAnalytics<T>(
  websiteId: string | undefined,
  endpoint: Endpoint,
  period: Period,
  limit?: number,
  options: { enabled?: boolean } = {},
) {
  const query = periodToApiQuery(period);
  return useQuery({
    queryKey: analyticsKeys.endpoint(websiteId ?? '', endpoint, query, limit),
    queryFn: () =>
      apiFetch<T>(
        `/api/websites/${websiteId}/analytics/${endpoint}?${query}${limit ? `&limit=${limit}` : ''}`,
      ),
    enabled: !!websiteId && (options.enabled ?? true),
  });
}

/**
 * Downloads the CSV report. A plain link cannot be used because the access token lives in memory,
 * so this fetches with the auth header, then saves the blob via a temporary object URL.
 */
export async function downloadReport(websiteId: string, period: Period): Promise<void> {
  const url = `/api/websites/${websiteId}/reports/export?${periodToApiQuery(period)}`;
  const send = () => {
    const token = getAccessToken();
    return fetch(url, { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
  };
  let res = await send();
  if (res.status === 401 && (await refreshAccessToken())) res = await send();
  if (!res.ok) throw new ApiError(res.status, 'EXPORT_FAILED', res.statusText || 'Export failed');
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="?([^";]+)"?/.exec(disposition);
  const filename = match?.[1] ?? `report-${period.period}.csv`;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    // Deferred: revoking right after click() can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
