import { Inbox } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/common/states';
import { formatCompact, formatNumber } from '@/lib/format';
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

/** Compact number (1.2K) with the exact value in a tooltip. */
function Num({ value }: { value: number }) {
  const exact = formatNumber(value);
  const short = formatCompact(value);
  return <span title={short === exact ? undefined : exact}>{short}</span>;
}

/**
 * Numeric column width from its header, so long localized headers ("TASHRIFCHILAR") are never cut off
 * (measured in Chromium: uppercase + tracking averages ~0.86ch per character in Plus Jakarta Sans, whose "0" is wide;
 * 1ch per character keeps ~15% slack without starving the name column).
 */
const numericColumn = (header: string) => ({ width: `max(5rem, calc(${header.length}ch + 1rem))` });

/** Ranked list as a real table; each row has a soft gradient bar behind it whose width is relative to the largest value. */
export function BreakdownTable({ label, valueLabel, secondaryLabel, rows, loading, error, onRetry }: Props) {
  if (loading) {
    return (
      <div aria-busy="true" aria-label={t('common.loading')} className="space-y-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" style={{ opacity: 1 - i * 0.14 }} />
        ))}
      </div>
    );
  }
  if (error) return <ErrorState title={t('analytics.error.title')} error={error} onRetry={onRetry} />;
  if (!rows || rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        <Inbox className="h-5 w-5" aria-hidden="true" />
        <p>{t('table.empty')}</p>
      </div>
    );
  }
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-separate border-spacing-y-1 text-sm" aria-label={label}>
        <thead>
          <tr className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="px-2 py-1 font-semibold">
              {label}
            </th>
            {secondaryLabel && (
              <th scope="col" className="whitespace-nowrap px-2 py-1 text-right font-semibold" style={numericColumn(secondaryLabel)}>
                {secondaryLabel}
              </th>
            )}
            <th scope="col" className="whitespace-nowrap px-2 py-1 text-right font-semibold" style={numericColumn(valueLabel)}>
              {valueLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="group [&>td]:transition-colors [&>td]:duration-150 [&:hover>td]:bg-foreground/[0.04]">
              <td className="relative h-10 rounded-l-md px-2">
                <span
                  aria-hidden="true"
                  className="bar-fill absolute inset-y-0.5 left-0 rounded-md transition-[width] duration-300"
                  style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
                />
                <span className="relative flex items-center gap-2" title={r.tag ? `${r.label} (${r.tag})` : r.label}>
                  <span className="max-w-full shrink-0 truncate">{r.label}</span>
                  {/* The category badge gives way before the name does (long localized categories, e.g. "IJTIMOIY TARMOQ"). */}
                  {r.tag && (
                    <span className="min-w-0 truncate rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {r.tag}
                    </span>
                  )}
                </span>
              </td>
              {secondaryLabel && (
                <td className="px-2 text-right tabular-nums text-muted-foreground">
                  {r.secondary === undefined ? '' : <Num value={r.secondary} />}
                </td>
              )}
              <td className="rounded-r-md px-2 text-right font-semibold tabular-nums">{r.valueText ?? <Num value={r.value} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
