import { useId } from 'react';
import { NavLink, useMatch, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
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
import { t, type MessageKey } from '@/i18n';

function Item({ to, icon: Icon, label, end, onNavigate }: { to: string; icon: LucideIcon; label: string; end?: boolean; onNavigate?: () => void }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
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

/** Sidebar body, shared by the desktop rail and the mobile drawer. */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const selectId = useId();
  const navigate = useNavigate();
  const match = useMatch('/websites/:websiteId/*');
  const rawId = match?.params.websiteId;
  const websiteId = rawId && rawId !== 'new' ? rawId : undefined;
  const subPath = match?.params['*'] ? `/${match.params['*']}` : '';
  const { data: websites, isLoading } = useWebsites();
  const [searchParams] = useSearchParams();
  // Keep the selected period when moving between a website's pages or switching websites.
  const search = periodSearch(searchParams);

  function onSelect(id: string) {
    if (!id) return;
    // Keep the current sub-route when switching websites (e.g. /pages stays /pages).
    navigate(`/websites/${id}${websiteId ? subPath : ''}${websiteId ? search : ''}`);
    onNavigate?.();
  }

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className="px-1 pt-1">
        <Logo />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={selectId} className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t('nav.website')}
        </label>
        <div className="relative">
          <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <select
            id={selectId}
            value={websiteId ?? ''}
            disabled={isLoading || !websites?.length}
            onChange={(e) => onSelect(e.target.value)}
            aria-label={t('nav.selectWebsite')}
            className="h-10 w-full cursor-pointer appearance-none truncate rounded-md border border-input bg-background pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            <option value="" disabled>
              {isLoading ? t('common.loading') : websites?.length ? t('nav.selectWebsite') : t('nav.noWebsites')}
            </option>
            {websites?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <nav aria-label={t('nav.primary')} className="flex-1 space-y-6 overflow-y-auto">
        <div className="space-y-1">
          <Item to="/" end icon={LayoutDashboard} label={t('nav.dashboard')} onNavigate={onNavigate} />
          <Item to="/websites" end icon={Globe} label={t('nav.websites')} onNavigate={onNavigate} />
          <Item to="/websites/new" icon={Plus} label={t('nav.addWebsite')} onNavigate={onNavigate} />
        </div>
        {websiteId && (
          <div className="space-y-1">
            {SITE_NAV.map((n) => (
              <Item key={n.sub} to={`/websites/${websiteId}${n.sub}${n.sub === '/settings' ? '' : search}`} end={n.end} icon={n.icon} label={t(n.label)} onNavigate={onNavigate} />
            ))}
          </div>
        )}
      </nav>
    </div>
  );
}
