import { AppError } from './errors';

export const DAY_MS = 86_400_000;
export const MAX_RANGE_DAYS = 366;

export type PeriodName = 'today' | 'yesterday' | '7d' | '30d' | 'custom';
export interface PeriodQuery {
  period?: string;
  from?: string;
  to?: string;
}
/** Half-open UTC range `[from, to)`. */
export interface ResolvedPeriod {
  from: Date;
  to: Date;
  interval: 'hour' | 'day';
}

export const startOfUtcDay = (d: Date): Date =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** `YYYY-MM-DD` of a date in UTC. */
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);

function invalid(field: string, message: string): never {
  throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request', { query: [{ path: field, message }] });
}

function parseDay(field: string, value: string | undefined): Date {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid(field, 'Expected YYYY-MM-DD');
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || isoDay(d) !== value) invalid(field, 'Not a valid calendar date');
  return d;
}

export function resolvePeriod(query: PeriodQuery, now: Date): ResolvedPeriod {
  const today = startOfUtcDay(now);
  const day = (offset: number) => new Date(today.getTime() + offset * DAY_MS);
  switch (query.period) {
    case 'today':
      return { from: today, to: day(1), interval: 'hour' };
    case 'yesterday':
      return { from: day(-1), to: today, interval: 'hour' };
    case '7d':
      return { from: day(-6), to: day(1), interval: 'day' };
    case '30d':
      return { from: day(-29), to: day(1), interval: 'day' };
    case 'custom': {
      const from = parseDay('from', query.from);
      const to = parseDay('to', query.to);
      if (from > to) invalid('from', 'from must not be after to');
      const days = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
      if (days > MAX_RANGE_DAYS) invalid('to', `Range must not exceed ${MAX_RANGE_DAYS} days`);
      return { from, to: new Date(to.getTime() + DAY_MS), interval: 'day' };
    }
    default:
      return invalid('period', 'Expected one of today, yesterday, 7d, 30d, custom');
  }
}

/**
 * Timestamp bind value for raw SQL. Columns are `timestamp` (naive UTC); a Date parameter would be sent as
 * timestamptz and compared in the DB session time zone, shifting results on non-UTC servers. An ISO string
 * cast with `::timestamp` is zone-independent.
 */
export const ts = (d: Date): string => d.toISOString();
