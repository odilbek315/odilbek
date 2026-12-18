import { NavLink, useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Check,
  ChevronsUpDown,
  Cpu,
  FileText,
  Globe2,
  LayoutDashboard,
  Link2,
  Plus,
  Settings,
  Target,
  Globe,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { periodSearch } from '@/lib/period';
import { useWebsites } from '@/features/websites/api';
import { Logo } from '@/features/auth/AuthLayout';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { t, type MessageKey } from '@/i18n';

/** Rounded "favicon" made of the site's initial. */
export function SiteAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-chart-2 text-sm font-bold text-primary-foreground shadow-sm',
        className,
      )}
    >
      {(name.trim().charAt(0) || '?').toUpperCase()}
    </span>
  );
}

function Item({ to, icon: Icon, label, end, onNavigate }: { to: string; icon: LucideIcon; label: string; end?: boolean; onNavigate?: () => void }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-10',
          isActive
            ? 'bg-primary/10 text-foreground before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary dark:bg-primary/15'
            : 'text-muted-foreground hover:bg-foreground/5 hover:text-foreground',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('h-4 w-4 shrink-0', isActive && 'text-primary')} aria-hidden="true" />
          <span className="truncate">{label}</span>
        </>
      )}
    </NavLink>
  );
}

const SITE_NAV: { sub: string; icon: LucideIcon; label: MessageKey; end?: boolean }[] = [
  { sub: '', icon: BarChart3, label: 'nav.overview', end: true },
  { sub: '/pages', icon: FileText, label: 'nav.pages' },
  { sub: '/sources', icon: Link2, label: 'nav.sources' },
  { sub: '/technology', icon: Cpu, label: 'nav.technology' },
  { sub: '/geography', icon: Globe2, label: 'nav.geography' },
  { sub: '/goals', icon: Target, label: 'nav.goals' },
  { sub: '/settings', icon: Settings, label: 'nav.settings' },
];

/** Dropdown that shows the current website (avatar + domain) and switches between websites. */
function WebsiteSwitcher({ websiteId, onSelect, onAdd }: { websiteId?: string; onSelect: (id: string) => void; onAdd: () => void }) {
  const { data: websites, isLoading } = useWebsites();
  const current = websites?.find((w) => w.id === websiteId);

  if (isLoading) return <Skeleton className="h-14 w-full rounded-xl" />;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={current ? t('nav.switchWebsite', { name: current.name }) : t('nav.selectWebsite')}
        className="glass-flat flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {current ? (
          <SiteAvatar name={current.name} />
        ) : (
          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Globe className="h-4 w-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">
            {current ? current.name : websites?.length ? t('nav.selectWebsite') : t('nav.noWebsites')}
          </span>
          {current && <span className="block truncate text-xs text-muted-foreground">{current.domain}</span>}
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-[15rem]">
        {!!websites?.length && (
          <>
            <DropdownMenuLabel className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('nav.websites')}</DropdownMenuLabel>
            {websites.map((w) => (
              <DropdownMenuItem key={w.id} onSelect={() => onSelect(w.id)} aria-current={w.id === websiteId ? 'true' : undefined}>
                <SiteAvatar name={w.name} className="h-7 w-7 rounded-md text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{w.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{w.domain}</span>
                </span>
                {w.id === websiteId && <Check className="text-primary" aria-hidden="true" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={onAdd}>
          <Plus aria-hidden="true" /> {t('nav.addWebsite')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Sidebar body, shared by the desktop rail and the mobile drawer. */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate();
  const match = useMatch('/websites/:websiteId/*');
  const rawId = match?.params.websiteId;
  const websiteId = rawId && rawId !== 'new' ? rawId : undefined;
  const subPath = match?.params['*'] ? `/${match.params['*']}` : '';
  const [searchParams] = useSearchParams();
  // Keep the selected period when moving between a website's pages or switching websites.
  const search = periodSearch(searchParams);

  function onSelect(id: string) {
    // Keep the current sub-route when switching websites (e.g. /pages stays /pages).
    navigate(`/websites/${id}${websiteId ? subPath : ''}${websiteId ? search : ''}`);
    onNavigate?.();
  }

  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <div className="px-1 pt-1">
        <Logo />
      </div>

      <WebsiteSwitcher
        websiteId={websiteId}
        onSelect={onSelect}
        onAdd={() => {
          navigate('/websites/new');
          onNavigate?.();
        }}
      />

      <nav aria-label={t('nav.primary')} className="-mx-1 flex-1 space-y-5 overflow-y-auto px-1">
        <div className="space-y-1">
          <Item to="/" end icon={LayoutDashboard} label={t('nav.dashboard')} onNavigate={onNavigate} />
          <Item to="/websites" end icon={Globe} label={t('nav.websites')} onNavigate={onNavigate} />
          <Item to="/websites/new" icon={Plus} label={t('nav.addWebsite')} onNavigate={onNavigate} />
        </div>
        {websiteId && (
          <div className="space-y-1">
            <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('nav.website')}</p>
            {SITE_NAV.map((n) => (
              <Item key={n.sub} to={`/websites/${websiteId}${n.sub}${n.sub === '/settings' ? '' : search}`} end={n.end} icon={n.icon} label={t(n.label)} onNavigate={onNavigate} />
            ))}
          </div>
        )}
      </nav>
    </div>
  );
}
