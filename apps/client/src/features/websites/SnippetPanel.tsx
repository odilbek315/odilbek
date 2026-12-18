import { Skeleton } from '@/components/ui/skeleton';
import { CopyButton } from '@/components/common/CopyButton';
import { ErrorState } from '@/components/common/states';
import { useSnippet } from './api';
import { t } from '@/i18n';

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
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('snippet.instructions')}</p>
      <div className="relative">
        <pre
          tabIndex={0}
          aria-label={t('snippet.title')}
          className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border bg-muted p-4 pr-4 font-mono text-xs leading-relaxed"
        >
          <code>{data.snippet}</code>
        </pre>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {t('snippet.trackingId')}: <span className="font-mono">{data.trackingId}</span>
        </p>
        <CopyButton text={data.snippet} label={t('snippet.copy')} successMessage={t('snippet.copied')} />
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>{t('snippet.step1')}</li>
        <li>{t('snippet.step2')}</li>
        <li>{t('snippet.step3')}</li>
      </ol>
    </div>
  );
}
