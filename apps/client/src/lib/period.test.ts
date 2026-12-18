import { describe, expect, it } from 'vitest';
import { DEFAULT_PERIOD, parsePeriod, periodToApiQuery, periodToParams, validateCustomRange } from './period';

describe('period', () => {
  it('defaults to 7d for missing or unknown values', () => {
    expect(parsePeriod(new URLSearchParams(''))).toEqual(DEFAULT_PERIOD);
    expect(parsePeriod(new URLSearchParams('period=bogus'))).toEqual({ period: '7d' });
  });

  it('parses presets', () => {
    for (const p of ['today', 'yesterday', '7d', '30d'] as const) {
      expect(parsePeriod(new URLSearchParams(`period=${p}`))).toEqual({ period: p });
    }
  });

  it('round-trips a custom range', () => {
    const value = { period: 'custom', from: '2026-12-01', to: '2026-12-10' } as const;
    const params = periodToParams(value);
    expect(params.toString()).toBe('period=custom&from=2026-12-01&to=2026-12-10');
    expect(parsePeriod(params)).toEqual(value);
  });

  it('round-trips presets without from/to', () => {
    expect(periodToParams({ period: '30d' }).toString()).toBe('period=30d');
    expect(parsePeriod(periodToParams({ period: 'today' }))).toEqual({ period: 'today' });
  });

  it('falls back to 7d for invalid custom ranges', () => {
    const bad = [
      'period=custom',
      'period=custom&from=2026-12-10&to=2026-12-01',
      'period=custom&from=2026-02-30&to=2026-03-01',
      'period=custom&from=abc&to=2026-03-01',
      'period=custom&from=2025-01-01&to=2026-12-01',
    ];
    for (const q of bad) expect(parsePeriod(new URLSearchParams(q))).toEqual({ period: '7d' });
  });

  it('allows at most 366 days inclusive', () => {
    expect(validateCustomRange('2025-12-17', '2026-12-18')).toBe(false); // 367 days inclusive
    expect(validateCustomRange('2025-12-18', '2026-12-18')).toBe(true); // 366 days inclusive
    expect(validateCustomRange('2026-12-01', '2026-12-01')).toBe(true);
  });

  it('builds the API query string', () => {
    expect(periodToApiQuery({ period: '7d' })).toBe('period=7d');
    expect(periodToApiQuery({ period: 'custom', from: '2026-12-01', to: '2026-12-02' })).toBe(
      'period=custom&from=2026-12-01&to=2026-12-02',
    );
  });
});
