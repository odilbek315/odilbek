import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/common/states';
import { formatNumber } from '@/lib/format';
import { t } from '@/i18n';

export interface BreakdownRow {
  key: string;
  label: string;
  value: number;
  /** Optional small muted badge next to the label (e.g. the source type). */
  tag?: string;
  /** Optional second numeric column (e.g. pageviews). */
  secondary?: number;
  /** Text shown instead of the formatted value (e.g. "42.5%"). */
  valueText?: string;
}

interface Props {
  /** Header of the label column (also the table's accessible name). */
  label: string;
  valueLabel: string;
  secondaryLabel?: string;
  rows?: BreakdownRow[];
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** Compact variant used inside overview panels. */
  className?: string;
}

/** Ranked list as a real table; each row has a bar behind it whose width is relative to the largest value. */
export function BreakdownTable({ label, valueLabel, secondaryLabel, rows, loading, error, onRetry }: Props) {
  if (loading) {
    return (
      <div aria-busy="true" aria-label={t('common.loading')} className="space-y-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    );
  }
  if (error) return <ErrorState title={t('analytics.error.title')} error={error} onRetry={onRetry} />;
  if (!rows || rows.length === 0) {
    return <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{t('table.empty')}</p>;
  }
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-separate border-spacing-y-1 text-sm" aria-label={label}>
        <thead>
          <tr className="text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="px-2 py-1 font-medium">
              {label}
            </th>
            {secondaryLabel && (
              <th scope="col" className="w-24 px-2 py-1 text-right font-medium">
                {secondaryLabel}
              </th>
            )}
            <th scope="col" className="w-24 px-2 py-1 text-right font-medium">
              {valueLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="group">
              <td className="relative h-9 rounded-l-md px-2">
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 rounded-md bg-primary/10 group-hover:bg-primary/15"
                  style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
                />
                <span className="relative flex items-center gap-2" title={r.label}>
                  <span className="truncate">{r.label}</span>
                  {r.tag && (
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      {r.tag}
                    </span>
                  )}
                </span>
              </td>
              {secondaryLabel && (
                <td className="px-2 text-right tabular-nums text-muted-foreground">
                  {r.secondary === undefined ? '' : formatNumber(r.secondary)}
                </td>
              )}
              <td className="rounded-r-md px-2 text-right font-medium tabular-nums">{r.valueText ?? formatNumber(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
