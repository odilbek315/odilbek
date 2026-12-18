import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

export const PRESETS = ['today', 'yesterday', '7d', '30d'] as const;
export type PeriodKey = (typeof PRESETS)[number] | 'custom';

export interface Period {
  period: PeriodKey;
  /** YYYY-MM-DD, only for `custom`. */
  from?: string;
  to?: string;
}

export const DEFAULT_PERIOD: Period = { period: '7d' };
export const MAX_RANGE_DAYS = 366;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** Parses a YYYY-MM-DD string into a UTC timestamp, or null if it is not a real calendar date. */
function parseDay(value: string): number | null {
  if (!DAY_RE.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString().slice(0, 10) === value ? ms : null;
}

/** Same rules as the server: real dates, from <= to, at most 366 days (inclusive). */
export function validateCustomRange(from: string | null | undefined, to: string | null | undefined): boolean {
  if (!from || !to) return false;
  const a = parseDay(from);
  const b = parseDay(to);
  if (a === null || b === null || a > b) return false;
  return (b - a) / DAY_MS + 1 <= MAX_RANGE_DAYS;
}

export function parsePeriod(params: URLSearchParams): Period {
  const raw = params.get('period');
  if ((PRESETS as readonly string[]).includes(raw ?? '')) return { period: raw as (typeof PRESETS)[number] };
  if (raw === 'custom') {
    const from = params.get('from');
    const to = params.get('to');
    if (validateCustomRange(from, to)) return { period: 'custom', from: from as string, to: to as string };
  }
  return { ...DEFAULT_PERIOD };
}

export function periodToParams(value: Period): URLSearchParams {
  const params = new URLSearchParams({ period: value.period });
  if (value.period === 'custom' && value.from && value.to) {
    params.set('from', value.from);
    params.set('to', value.to);
  }
  return params;
}

/** Query string for the analytics API (no leading `?`). */
export function periodToApiQuery(value: Period): string {
  return periodToParams(value).toString();
}

/** Period state kept in the URL; other search params are preserved. */
export function usePeriod(): [Period, (next: Period) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.toString();
  const value = useMemo(() => parsePeriod(new URLSearchParams(raw)), [raw]);
  const set = useCallback(
    (next: Period) => {
      setParams(
        (prev) => {
          const merged = new URLSearchParams(prev);
          for (const k of ['period', 'from', 'to']) merged.delete(k);
          periodToParams(next).forEach((v, k) => merged.set(k, v));
          return merged;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [value, set];
}

/** `?period=…` suffix to append to in-app links so the period survives navigation ('' when default and absent). */
export function periodSearch(params: URLSearchParams): string {
  if (!params.has('period')) return '';
  return `?${periodToParams(parsePeriod(params)).toString()}`;
}
