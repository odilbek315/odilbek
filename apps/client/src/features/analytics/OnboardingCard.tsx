import { Radar } from 'lucide-react';
import { SnippetPanel } from '@/features/websites/SnippetPanel';
import { t } from '@/i18n';

/**
 * Shown on the overview while a website has no data in the selected period and nobody is online.
 * The parent keeps polling the realtime endpoint; this card disappears as soon as a visit arrives.
 */
export function OnboardingCard({ websiteId }: { websiteId: string }) {
  return (
    <section aria-labelledby="onboarding-title" className="glass animate-enter overflow-hidden rounded-xl">
      <div className="flex flex-col gap-4 border-b border-[hsl(var(--glass-border))] p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="flex min-w-0 gap-4">
          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Radar className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h2 id="onboarding-title" className="text-lg font-semibold">
              {t('onboarding.title')}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t('onboarding.body')}</p>
          </div>
        </div>
        <p
          role="status"
          className="inline-flex h-9 shrink-0 items-center gap-2 self-start rounded-full bg-primary/10 px-3 text-sm font-medium text-accent-foreground"
        >
          <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
          </span>
          {t('onboarding.listening')}
        </p>
      </div>
      <div className="p-5 sm:p-6">
        <SnippetPanel websiteId={websiteId} />
      </div>
    </section>
  );
}
