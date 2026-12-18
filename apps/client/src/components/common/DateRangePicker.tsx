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
}

export function DateRangePicker({ value, onChange }: Props) {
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
        <label htmlFor={selectId} className="block text-xs font-medium text-muted-foreground">
          {t('period.label')}
        </label>
        <select
          id={selectId}
          value={showCustom ? 'custom' : value.period}
          onChange={(e) => onSelect(e.target.value as PeriodKey)}
          className="h-10 cursor-pointer rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            <label htmlFor={`${selectId}-from`} className="block text-xs font-medium text-muted-foreground">
              {t('period.from')}
            </label>
            <Input id={`${selectId}-from`} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${selectId}-to`} className="block text-xs font-medium text-muted-foreground">
              {t('period.to')}
            </label>
            <Input id={`${selectId}-to`} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="w-40" />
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
