import { Skeleton } from '@/components/ui/skeleton';
import { CopyButton } from '@/components/common/CopyButton';
import { ErrorState } from '@/components/common/states';
import { useSnippet } from './api';
import { t } from '@/i18n';

const STEPS = ['snippet.step1', 'snippet.step2', 'snippet.step3'] as const;

/** Embed snippet with copy button and install instructions. Has loading + error states. */
export function SnippetPanel({ websiteId }: { websiteId: string }) {
  const { data, isLoading, isError, error, refetch } = useSnippet(websiteId);

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label={t('common.loading')}>
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (isError || !data) return <ErrorState title={t('snippet.error.title')} error={error} onRetry={() => void refetch()} />;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t('snippet.instructions')}</p>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((key, i) => (
          <li key={key} className="glass-flat flex gap-3 rounded-lg p-3 text-sm">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
            >
              {i + 1}
            </span>
            <span>{t(key)}</span>
          </li>
        ))}
      </ol>
      <pre
        tabIndex={0}
        aria-label={t('snippet.title')}
        className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border bg-muted/70 p-4 font-mono text-xs leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <code>{data.snippet}</code>
      </pre>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {t('snippet.trackingId')}: <span className="font-mono">{data.trackingId}</span>
        </p>
        <CopyButton text={data.snippet} label={t('snippet.copy')} successMessage={t('snippet.copied')} />
      </div>
    </div>
  );
}
