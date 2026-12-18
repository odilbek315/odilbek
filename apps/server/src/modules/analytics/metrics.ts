const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Share (percent, 1 decimal) of `part` in `total`; 0 when total is 0. */
export const percentage = (part: number, total: number): number => (total > 0 ? round1((part / total) * 100) : 0);

/** Bounce = sessions with pageviewCount <= 1 over all sessions, percent with 1 decimal; null with no sessions. */
export function bounceRate(sessions: { pageviewCount: number }[]): number | null {
  if (sessions.length === 0) return null;
  return percentage(sessions.filter((s) => s.pageviewCount <= 1).length, sessions.length);
}

/** Mean (lastActivityAt - startedAt) in whole seconds over sessions with pageviewCount > 1; null if none. */
export function averageDuration(
  sessions: { pageviewCount: number; startedAt: Date; lastActivityAt: Date }[],
): number | null {
  const multi = sessions.filter((s) => s.pageviewCount > 1);
  if (multi.length === 0) return null;
  const total = multi.reduce((sum, s) => sum + (s.lastActivityAt.getTime() - s.startedAt.getTime()), 0);
  return Math.round(total / multi.length / 1000);
}

/**
 * Goal conversion rate in percent (1 decimal): converting distinct visitors / distinct visitors with any event
 * in range. Numerator is a subset of the denominator, so it never exceeds 100 (no cap); 0 visitors -> 0.
 */
export function conversionRate(conversions: number, visitors: number): number {
  return percentage(conversions, visitors);
}
