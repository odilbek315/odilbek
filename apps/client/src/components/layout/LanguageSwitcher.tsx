import { Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LOCALES, t, type Locale } from '@/i18n';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';

/**
 * Compact language menu: globe + "EN"/"UZ" trigger (44px target on mobile, like the theme toggle), options in
 * their own language (with `lang` so screen readers pronounce them correctly). Switching re-renders in place.
 */
export function LanguageSwitcher({ className, align = 'end' }: { className?: string; align?: 'start' | 'end' }) {
  const { locale, setLocale } = useLocale();
  const current = LOCALES.find((l) => l.code === locale) ?? LOCALES[0]!;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label={t('language.current', { name: current.nativeName })}
          className={cn('h-11 min-w-11 gap-1.5 px-2.5 sm:h-10 sm:min-w-10', className)}
        >
          <Globe aria-hidden="true" />
          <span aria-hidden="true" className="text-xs font-semibold tracking-wide">
            {current.short}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="min-w-44">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{t('language.label')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={locale} onValueChange={(v) => setLocale(v as Locale)}>
          {LOCALES.map((l) => (
            <DropdownMenuRadioItem key={l.code} value={l.code} lang={l.code} className="justify-between gap-4">
              <span>{l.nativeName}</span>
              <span aria-hidden="true" className="text-xs text-muted-foreground">
                {l.short}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
