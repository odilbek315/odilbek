import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SidebarContent } from './Sidebar';
import { TopBar } from './TopBar';
import { t } from '@/i18n';

/**
 * Authenticated layout: floating glass sidebar on >= lg, slide-in drawer with a scrim below.
 * The sticky glass top bar carries the breadcrumb, period selector, realtime badge, theme and account menus.
 * Pages render into <main id="main"> via <Outlet />; a page can put its own `PageHeader` at the top.
 */
export function AppShell() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only z-[60] rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t('common.skipToContent')}
      </a>

      <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-64 overflow-hidden rounded-2xl lg:block">
        <SidebarContent />
      </aside>

      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="scrim fixed inset-0 z-50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 lg:hidden" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="glass-strong fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] rounded-r-2xl border-l-0 duration-300 ease-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left lg:hidden"
          >
            <DialogPrimitive.Title className="sr-only">{t('nav.primary')}</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" className="absolute right-2 top-2 z-10" aria-label={t('nav.closeMenu')}>
                <X aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>

        <div className="lg:pl-[16.75rem]">
          <TopBar
            menuTrigger={
              <DialogPrimitive.Trigger asChild>
                <Button variant="ghost" size="icon" className="-ml-1 lg:hidden" aria-label={t('nav.openMenu')}>
                  <Menu aria-hidden="true" />
                </Button>
              </DialogPrimitive.Trigger>
            }
          />
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-6 focus:outline-none sm:px-6 sm:py-8">
            <Outlet />
          </main>
        </div>
      </DialogPrimitive.Root>
    </div>
  );
}
