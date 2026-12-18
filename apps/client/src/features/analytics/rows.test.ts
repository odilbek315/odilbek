import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '@/i18n';
import { deviceRows, sourceRows } from './rows';

const row = (sourceType: string, sourceName: string | null) => ({ sourceType, sourceName, visitors: 5, visits: 7 });

describe('sourceRows', () => {
  it('labels DIRECT rows (null name) as "Direct / None", not "Unknown"', () => {
    const [r] = sourceRows([row('DIRECT', null)]);
    expect(r.label).toBe('Direct / None');
    expect(r.tag).toBeUndefined();
    expect(r).toMatchObject({ key: 'DIRECT:null', value: 5, secondary: 7 });
  });
  it('uses the source name as label and the type as tag', () => {
    expect(sourceRows([row('SEARCH', 'Google')])[0]).toMatchObject({ label: 'Google', tag: 'Search' });
    expect(sourceRows([row('SOCIAL', 'Telegram')])[0]).toMatchObject({ label: 'Telegram', tag: 'Social' });
    expect(sourceRows([row('REFERRAL', 'blog.example.org')])[0]).toMatchObject({ label: 'blog.example.org', tag: 'Referral' });
    expect(sourceRows([row('CAMPAIGN', 'newsletter')])[0]).toMatchObject({ label: 'newsletter', tag: 'Campaign' });
  });
  it('falls back to the type label when a non-direct row has no name', () => {
    expect(sourceRows([row('SOCIAL', null)])[0].label).toBe('Social');
  });
  it('falls back to "Unknown" for an unrecognised type without a name', () => {
    expect(sourceRows([row('WEIRD', null)])[0]).toMatchObject({ label: 'Unknown' });
  });
});

describe('deviceRows', () => {
  afterEach(() => setLocale('en'));
  const dev = (name: string) => ({ name, visitors: 3, percentage: 50 });
  it('translates known device types and keeps the raw key', () => {
    expect(deviceRows([dev('desktop'), dev('mobile'), dev('tablet')]).map((r) => r.label)).toEqual(['Desktop', 'Mobile', 'Tablet']);
    setLocale('uz');
    const rows = deviceRows([dev('desktop'), dev('mobile'), dev('tablet')]);
    expect(rows.map((r) => r.label)).toEqual(['Kompyuter', 'Mobil', 'Planshet']);
    expect(rows.map((r) => r.key)).toEqual(['desktop', 'mobile', 'tablet']);
  });
  it('falls back to the raw value, or Unknown when empty', () => {
    expect(deviceRows([dev('console')])[0].label).toBe('console');
    expect(deviceRows([dev('')])[0].label).toBe('Unknown');
  });
  it('can show the percentage', () => {
    expect(deviceRows([dev('mobile')], true)[0].valueText).toBe('3 (50%)');
  });
});
