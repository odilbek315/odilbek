import type { ReactNode } from 'react';
import { Link, useLocation, useMatch, useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import { RealtimeBadge } from '@/features/analytics/RealtimeBadge';
import { useWebsite } from '@/features/websites/api';
import { periodSearch, usePeriod } from '@/lib/period';
import { t, type MessageKey } from '@/i18n';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

const SECTION: Record<string, MessageKey> = {
  '': 'nav.overview',
  pages: 'nav.pages',
  sources: 'nav.sources',
  technology: 'nav.technology',
  geography: 'nav.geography',
  goals: 'nav.goals',
  settings: 'nav.settings',
};

const TOP: Record<string, MessageKey> = {
  '/': 'nav.dashboard',
  '/websites': 'nav.websites',
  '/websites/new': 'nav.addWebsite',
  '/profile': 'nav.profile',
};

function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label={t('nav.breadcrumb')} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${i}-${c.label}`} className={last ? 'flex min-w-0 items-center gap-1.5' : 'hidden min-w-0 items-center gap-1.5 sm:flex'}>
              {c.to && !last ? (
                <Link
                  to={c.to}
                  className="truncate rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {c.label}
                </Link>
              ) : (
                <span aria-current={last ? 'page' : undefined} className="truncate font-semibold">
                  {c.label}
                </span>
              )}
              {!last && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function PeriodControl() {
  const [period, setPeriod] = usePeriod();
  return <DateRangePicker compact value={period} onChange={setPeriod} />;
}

/**
 * Sticky glass bar: menu button (mobile), breadcrumb, period selector + realtime badge (website analytics pages),
 * language switcher, theme toggle and account menu. On narrow screens the analytics controls wrap onto a second row.
 */
export function TopBar({ menuTrigger }: { menuTrigger: ReactNode }) {
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const match = useMatch('/websites/:websiteId/*');
  const rawId = match?.params.websiteId;
  const websiteId = rawId && rawId !== 'new' ? rawId : undefined;
  const section = (match?.params['*'] ?? '').split('/')[0];
  const { data: website, isSuccess } = useWebsite(websiteId);

  let crumbs: { label: string; to?: string }[] = [];
  if (websiteId) {
    const key = SECTION[section];
    crumbs = [
      ...(isSuccess ? [{ label: website.name, to: `/websites/${websiteId}${periodSearch(searchParams)}` }] : []),
      ...(key ? [{ label: t(key) }] : []),
    ];
  } else {
    const key = TOP[pathname.replace(/\/+$/, '') || '/'];
    if (key) crumbs = [{ label: t(key) }];
  }

  // Gate on the route only, so the controls don't flicker away while the website loads or errors.
  const showAnalytics = !!websiteId && section !== 'settings' && section in SECTION;

  return (
    <header className="glass sticky top-0 z-20 border-x-0 border-t-0 lg:top-3 lg:mx-3 lg:mt-3 lg:rounded-2xl lg:border-x lg:border-t">
      <div className="flex min-h-16 flex-wrap items-center gap-x-2 gap-y-2 px-3 py-2.5 sm:px-4">
        {menuTrigger}
        <Crumbs items={crumbs} />
        {showAnalytics && (
          <div className="order-last flex basis-full flex-wrap items-center justify-between gap-2 md:order-none md:basis-auto md:justify-end">
            <PeriodControl />
            <RealtimeBadge websiteId={websiteId} />
          </div>
        )}
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

