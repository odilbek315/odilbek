import type { BreakdownRow } from '@/components/stats/BreakdownTable';
import type { CampaignRow, Countries, NamedRow, PageRow, SourceRow } from './api';
import { t } from '@/i18n';

export const pageRows = (rows: PageRow[]): BreakdownRow[] =>
  rows.map((r) => ({ key: r.path, label: r.path, value: r.visitors, secondary: r.pageviews }));

export const sourceRows = (rows: SourceRow[]): BreakdownRow[] =>
  rows.map((r) => ({
    key: `${r.sourceType}:${r.sourceName}`,
    label: r.sourceName || t('table.unknown'),
    value: r.visitors,
    secondary: r.visits,
  }));

export const campaignRows = (rows: CampaignRow[]): BreakdownRow[] =>
  rows.map((r, i) => ({
    key: `${i}:${r.utmSource}:${r.utmMedium}:${r.utmCampaign}`,
    label: [r.utmSource, r.utmMedium, r.utmCampaign].filter(Boolean).join(' / ') || t('table.unknown'),
    value: r.visitors,
  }));

export const namedRows = (rows: NamedRow[], withPercent = false): BreakdownRow[] =>
  rows.map((r) => ({
    key: r.name,
    label: r.name || t('table.unknown'),
    value: r.visitors,
    valueText: withPercent ? `${r.visitors} (${r.percentage}%)` : undefined,
  }));

const regionNames = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
export function countryName(code: string): string {
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}

export const countryRows = (data: Countries): BreakdownRow[] =>
  data.rows.map((r) => ({ key: r.country, label: countryName(r.country), value: r.visitors }));
