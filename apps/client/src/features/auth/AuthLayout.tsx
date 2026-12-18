import type { ReactNode } from 'react';
import { BarChart3, Gauge, ServerCog, ShieldCheck, type LucideIcon } from 'lucide-react';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { cn } from '@/lib/utils';
import { t, type MessageKey } from '@/i18n';

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 font-bold tracking-tight', className)}>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-chart-2 text-primary-foreground shadow-md shadow-primary/25">
        <BarChart3 className="h-4 w-4" aria-hidden="true" />
      </span>
      {t('app.name')}
    </span>
  );
}

const BENEFITS: { icon: LucideIcon; title: MessageKey; body: MessageKey }[] = [
  { icon: ShieldCheck, title: 'auth.brand.benefit1.title', body: 'auth.brand.benefit1.body' },
  { icon: ServerCog, title: 'auth.brand.benefit2.title', body: 'auth.brand.benefit2.body' },
  { icon: Gauge, title: 'auth.brand.benefit3.title', body: 'auth.brand.benefit3.body' },
];

/** Split auth layout: brand panel (lg+) on the left, glass form card on the right (with a language menu); card only on small screens. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside aria-label={t('app.name')} className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex xl:p-16">
        <Logo className="text-lg" />
        <div className="max-w-lg">
          <p className="text-balance text-3xl font-bold leading-tight tracking-tight xl:text-4xl 2xl:text-5xl">{t('auth.brand.valueProp')}</p>
          <p className="mt-4 text-lg text-muted-foreground">{t('app.tagline')}</p>
          <ul className="mt-10 space-y-5">
            {BENEFITS.map(({ icon: Icon, title: titleKey, body }, i) => (
              <li key={titleKey} className="animate-enter flex gap-4" style={{ ['--i' as string]: i + 1 }}>
                <span aria-hidden="true" className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold">{t(titleKey)}</span>
                  <span className="block text-sm text-muted-foreground">{t(body)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} {t('app.name')}</p>
      </aside>

      <div className="relative flex items-center justify-center px-4 pb-10 pt-16 sm:px-8 lg:py-10">
        {/* No top bar on auth pages: the language menu sits in the form column's corner. */}
        <div className="absolute right-3 top-3 sm:right-4 sm:top-4">
          <LanguageSwitcher className="glass rounded-xl" />
        </div>
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo className="text-lg" />
          </div>
          <div className="glass-strong animate-enter rounded-2xl p-6 sm:p-8">
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mb-6 mt-1 text-sm text-muted-foreground">{subtitle}</p>
            {children}
          </div>
          <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>
        </div>
      </div>
    </main>
  );
}
