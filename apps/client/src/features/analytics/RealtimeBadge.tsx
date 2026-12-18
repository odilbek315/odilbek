import { useQuery } from '@tanstack/react-query';
import { analyticsKeys, fetchRealtime } from './api';
import { t } from '@/i18n';

export const REALTIME_INTERVAL_MS = 5000;

/**
 * Polling is delegated to TanStack Query: a single in-flight request per key (no overlap), cancelled
 * on unmount, paused while the tab is hidden. Only mounted inside website pages.
 */
export function realtimeQueryOptions(websiteId: string) {
  return {
    queryKey: analyticsKeys.realtime(websiteId),
    queryFn: () => fetchRealtime(websiteId),
    refetchInterval: REALTIME_INTERVAL_MS,
    refetchIntervalInBackground: false,
    staleTime: 0,
  } as const;
}

export function RealtimeBadge({ websiteId }: { websiteId: string }) {
  const { data } = useQuery(realtimeQueryOptions(websiteId));
  const count = data?.activeVisitors;
  const text = count === undefined ? '…' : count === 1 ? t('realtime.one') : t('realtime.count', { count });
  return (
    <div
      role="status"
      aria-live="polite"
      className="glass-flat inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-medium"
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
      </span>
      <span>{count === undefined ? <span className="sr-only">{t('realtime.label')}</span> : null}{text}</span>
    </div>
  );
}
