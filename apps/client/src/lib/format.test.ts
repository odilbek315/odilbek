import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '@/i18n';
import {
  fallbackDay,
  fallbackFor,
  fallbackNumber,
  formatCompact,
  formatDay,
  formatDuration,
  formatNumber,
  formatPercent,
  hasIntlData,
  looksLikeRootData,
} from './format';

afterEach(() => setLocale('en'));

const norm = (s: string) => s.replace(/[  ]/g, ' ');

describe('format', () => {
  it('formats duration as Xm Ys, null as dash', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(0)).toBe('0m 0s');
    expect(formatDuration(65)).toBe('1m 5s');
    expect(formatDuration(3599)).toBe('59m 59s');
  });
  it('formats percent', () => {
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(42.5)).toBe('42.5%');
    expect(formatPercent(100)).toBe('100%');
  });
  it('formats compact numbers', () => {
    expect(formatCompact(0)).toBe('0');
    expect(formatCompact(999)).toBe('999');
    expect(formatCompact(1234)).toBe('1.2K');
    expect(formatCompact(1_500_000)).toBe('1.5M');
  });
  it('formats dates in UTC', () => {
    // 23:30 UTC must not roll over into the next local day.
    expect(formatDay('2024-03-05T23:30:00Z')).toBe('Mar 5');
    expect(formatDay('2024-03-05T23:30:00Z', true)).toBe('Mar 5, 2024');
  });
});

describe('format (uz)', () => {
  it('uses Uzbek grouping and decimal separators', () => {
    setLocale('uz');
    expect(norm(formatNumber(1234567))).toBe('1 234 567');
    expect(formatPercent(42.5)).toBe('42,5%');
  });
  it('uses Uzbek compact suffixes', () => {
    setLocale('uz');
    expect(norm(formatCompact(1234))).toBe('1,2 ming');
  });
  it('uses Uzbek duration units', () => {
    setLocale('uz');
    expect(formatDuration(65)).toBe('1 daq. 5 s');
  });
  it('uses Uzbek month names in UTC', () => {
    setLocale('uz');
    expect(formatDay('2024-12-05T23:30:00Z')).toBe('5-dek');
    expect(formatDay('2024-12-05T23:30:00Z', true)).toBe('5-dek, 2024');
  });
});

describe('format (uz) without Intl locale data', () => {
  // Chromium ships no Uzbek CLDR data: Intl claims support but formats with root data ("M12 5", "1,234.5").
  it('detects root-only Intl data', () => {
    expect(hasIntlData('en-US')).toBe(true);
    expect(looksLikeRootData('M12')).toBe(true);
    expect(looksLikeRootData('dekabr')).toBe(false);
  });
  it('formats numbers, compact numbers and dates from the built-in Uzbek patterns', () => {
    const uz = fallbackFor('uz')!;
    expect(norm(fallbackNumber(1234567.5, uz))).toBe('1 234 567,5');
    expect(norm(fallbackNumber(1234, uz, { notation: 'compact', maximumFractionDigits: 1 }))).toBe('1,2 ming');
    expect(norm(fallbackNumber(2_500_000, uz, { notation: 'compact', maximumFractionDigits: 1 }))).toBe('2,5 mln');
    expect(fallbackDay(new Date('2024-12-05T23:30:00Z'), uz, false)).toBe('5-dek');
    expect(fallbackDay(new Date('2024-12-05T23:30:00Z'), uz, true)).toBe('5-dek, 2024');
  });
});
