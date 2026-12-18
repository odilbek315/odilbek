import { isoDay, DAY_MS, type ResolvedPeriod } from '../../lib/dates';
import { getOverview, getPages, getSources } from '../analytics/analytics.service';

/** Escapes one CSV cell: formula-injection guard (prefix ' for = + - @ and leading tab/CR), then RFC 4180 quoting. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let s = value;
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvRow = (cells: (string | number | null | undefined)[]): string => cells.map(csvCell).join(',');

export const TOP_N = 50;

export function exportFilename(domain: string, p: ResolvedPeriod): string {
  const safe = domain.replace(/[^a-zA-Z0-9.-]/g, '_');
  return `${safe}-${isoDay(p.from)}-${isoDay(new Date(p.to.getTime() - DAY_MS))}.csv`;
}

export async function buildCsv(website: { id: string; domain: string }, p: ResolvedPeriod): Promise<string> {
  const [overview, pages, sources] = await Promise.all([
    getOverview(website.id, p),
    getPages(website.id, p, TOP_N),
    getSources(website.id, p, TOP_N),
  ]);
  const lines: string[] = [
    csvRow(['Website', website.domain]),
    csvRow(['From', isoDay(p.from)]),
    csvRow(['To', isoDay(new Date(p.to.getTime() - DAY_MS))]),
    '',
    csvRow(['Overview']),
    csvRow(['Metric', 'Value']),
    csvRow(['Visitors', overview.visitors]),
    csvRow(['Visits', overview.visits]),
    csvRow(['Pageviews', overview.pageviews]),
    csvRow(['Bounce rate (%)', overview.bounceRate]),
    csvRow(['Average duration (s)', overview.avgDuration]),
    '',
    csvRow(['Top pages']),
    csvRow(['Path', 'Visitors', 'Pageviews']),
    ...pages.map((r) => csvRow([r.path, r.visitors, r.pageviews])),
    '',
    csvRow(['Top sources']),
    csvRow(['Type', 'Name', 'Visitors', 'Visits']),
    ...sources.map((r) => csvRow([r.sourceType, r.sourceName, r.visitors, r.visits])),
  ];
  return lines.join('\r\n') + '\r\n';
}
