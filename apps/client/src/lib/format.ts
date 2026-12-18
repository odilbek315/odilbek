const DASH = '—';

/** Seconds -> "Xm Ys"; null -> em dash. */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return DASH;
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** Percent value (already 0-100) -> "42.5%"; null -> em dash. */
export function formatPercent(value: number | null): string {
  return value === null ? DASH : `${value}%`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** 1234 -> "1.2K"; pair with `formatNumber` in a `title` for the exact value. */
export function formatCompact(value: number): string {
  return compact.format(value);
}
