import { describe, expect, it } from 'vitest';
import { en, type MessageKey } from './en';
import { uz } from './uz';

const placeholders = (s: string) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));

describe('uz dictionary', () => {
  const keys = Object.keys(en) as MessageKey[];

  it('has exactly the same keys as en', () => {
    expect(Object.keys(uz).sort()).toEqual([...keys].sort());
  });

  it.each(keys)('%s keeps the same {placeholders}', (key) => {
    expect(placeholders(uz[key])).toEqual(placeholders(en[key]));
  });

  it('has no empty messages', () => {
    for (const k of keys) expect(uz[k].trim(), k).not.toBe('');
  });

  it('uses one apostrophe style (ASCII \') for o\' and g\'', () => {
    for (const k of keys) expect(uz[k], k).not.toMatch(/[‘’ʻʼ`]/);
  });

  it('keeps the privacy copy as precise as en (pseudonymous ID, raw IPs never stored)', () => {
    expect(uz['auth.brand.benefit1.body']).toContain(
      'Tashriflar psevdonim identifikator bilan hisoblanadi; xom IP manzillar hech qachon saqlanmaydi.',
    );
  });

  it('keeps source category badges short enough to fit the 3-column panel untruncated', () => {
    // DIRECT is a row label, not a badge. 9 chars ("Kampaniya") is the longest verified to fit at 1440px and 375px.
    for (const k of ['source.type.SEARCH', 'source.type.SOCIAL', 'source.type.REFERRAL', 'source.type.CAMPAIGN'] as const) {
      expect(uz[k].length, `${k} = ${uz[k]}`).toBeLessThanOrEqual(9);
    }
  });

  it('never calls the pseudonymous counting "anonim"', () => {
    for (const k of keys) expect(uz[k].toLowerCase(), k).not.toContain('anonim');
  });

  it('keeps brand and technical identifiers untranslated', () => {
    expect(uz['app.name']).toBe('Private Analytics');
    expect(uz['overview.export']).toContain('CSV');
    expect(uz['geo.disabledTitle']).toContain('GeoIP');
    expect(uz['geo.disabledBody']).toContain('GEOIP_DB_PATH');
    expect(uz['snippet.step2']).toContain('<head>');
  });
});
