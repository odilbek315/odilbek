import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PRESETS, validateCustomRange, type Period, type PeriodKey } from '@/lib/period';
import { t } from '@/i18n';

const OPTIONS: PeriodKey[] = [...PRESETS, 'custom'];
const label = (k: PeriodKey) => t(`period.${k}` as const);

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
function defaultRange(): { from: string; to: string } {
  const now = new Date();
  return { from: isoDay(new Date(now.getTime() - 6 * 86_400_000)), to: isoDay(now) };
}

interface Props {
  value: Period;
  onChange: (next: Period) => void;
  /** Top-bar variant: visually hidden labels, no extra height. */
  compact?: boolean;
}

export function DateRangePicker({ value, onChange, compact }: Props) {
  const labelClass = compact ? 'sr-only' : 'block text-xs font-medium text-muted-foreground';
  const selectId = useId();
  const [customOpen, setCustomOpen] = useState(value.period === 'custom');
  const initial = value.period === 'custom' && value.from && value.to ? { from: value.from, to: value.to } : defaultRange();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [invalid, setInvalid] = useState(false);
  const showCustom = customOpen || value.period === 'custom';

  function onSelect(key: PeriodKey) {
    if (key === 'custom') {
      setCustomOpen(true);
      return;
    }
    setCustomOpen(false);
    setInvalid(false);
    onChange({ period: key });
  }

  function apply() {
    if (!validateCustomRange(from, to)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onChange({ period: 'custom', from, to });
  }

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <label htmlFor={selectId} className={labelClass}>
          {t('period.label')}
        </label>
        <select
          id={selectId}
          value={showCustom ? 'custom' : value.period}
          onChange={(e) => onSelect(e.target.value as PeriodKey)}
          className="h-11 cursor-pointer rounded-md border border-input bg-background/70 px-3 text-sm font-medium transition-colors duration-150 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10"
        >
          {OPTIONS.map((k) => (
            <option key={k} value={k}>
              {label(k)}
            </option>
          ))}
        </select>
      </div>
      {showCustom && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <div className="space-y-1">
            <label htmlFor={`${selectId}-from`} className={labelClass}>
              {t('period.from')}
            </label>
            <Input id={`${selectId}-from`} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="w-36 sm:w-40" />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${selectId}-to`} className={labelClass}>
              {t('period.to')}
            </label>
            <Input id={`${selectId}-to`} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="w-36 sm:w-40" />
          </div>
          <Button type="submit" variant="secondary">
            {t('period.apply')}
          </Button>
          {invalid && (
            <p role="alert" className="basis-full text-sm text-destructive">
              {t('period.invalid')}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
