import { forwardRef, useState, type ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/** Password field with a show/hide toggle. Forwards id/aria props (from `Field`) to the input. */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<ComponentProps<'input'>, 'type'>>(({ className, ...props }, ref) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={visible ? 'text' : 'password'} className={cn('pr-12', className)} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
        aria-pressed={visible}
        aria-controls={props.id}
        className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-md text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export type StrengthLevel = 0 | 1 | 2 | 3 | 4;

/** Rough client-side hint only (the server enforces the real rule: 8-128 characters). */
export function passwordStrength(value: string): StrengthLevel {
  if (!value) return 0;
  let score = 0;
  if (value.length >= 8) score++;
  if (value.length >= 12) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score++;
  else if (/\d/.test(value) || /[^A-Za-z0-9]/.test(value)) score += 0.5;
  return Math.max(1, Math.min(4, Math.floor(score))) as StrengthLevel;
}

const LEVEL_KEY = ['auth.strength.weak', 'auth.strength.weak', 'auth.strength.fair', 'auth.strength.good', 'auth.strength.strong'] as const;

/** Four-segment meter + text label (colour is never the only cue). */
export function PasswordStrength({ value }: { value: string }) {
  const level = passwordStrength(value);
  if (level === 0) return null;
  const tone = level <= 1 ? 'bg-destructive' : level === 2 ? 'bg-chart-2' : 'bg-success';
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors duration-200', i <= level ? tone : 'bg-muted')} />
        ))}
      </div>
      <p className="flex flex-wrap justify-between gap-x-2 text-xs text-muted-foreground" aria-live="polite">
        <span className="font-medium text-foreground">{t('auth.strength.label', { level: t(LEVEL_KEY[level]) })}</span>
        {level < 4 && <span>{t('auth.strength.tip')}</span>}
      </p>
    </div>
  );
}
