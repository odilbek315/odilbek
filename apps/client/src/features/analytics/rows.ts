import type { BreakdownRow } from '@/components/stats/BreakdownTable';
import type { CampaignRow, Countries, NamedRow, PageRow, SourceRow } from './api';
import { t } from '@/i18n';

export const pageRows = (rows: PageRow[]): BreakdownRow[] =>
  rows.map((r) => ({ key: r.path, label: r.path, value: r.visitors, secondary: r.pageviews }));

const SOURCE_TYPE_KEYS = {
  DIRECT: 'source.type.DIRECT',
  SEARCH: 'source.type.SEARCH',
  SOCIAL: 'source.type.SOCIAL',
  REFERRAL: 'source.type.REFERRAL',
  CAMPAIGN: 'source.type.CAMPAIGN',
} as const;
const typeLabel = (type: string): string | undefined =>
  type in SOURCE_TYPE_KEYS ? t(SOURCE_TYPE_KEYS[type as keyof typeof SOURCE_TYPE_KEYS]) : undefined;

export const sourceRows = (rows: SourceRow[]): BreakdownRow[] =>
  rows.map((r) => {
    const type = typeLabel(r.sourceType);
    const direct = r.sourceType === 'DIRECT';
    return {
      key: `${r.sourceType}:${r.sourceName}`,
      label: direct ? (type as string) : r.sourceName || type || t('table.unknown'),
      // The category as a small badge next to the name; DIRECT's label already is the category.
      tag: !direct && r.sourceName ? type : undefined,
      value: r.visitors,
      secondary: r.visits,
    };
  });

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
