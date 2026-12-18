import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '@/i18n';
import { formatCompact, formatDate, formatDuration, formatNumber, formatPercent } from './format';

afterEach(() => setLocale('en'));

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
    expect(formatDate('2024-03-05T23:30:00Z', { month: 'short', day: 'numeric' })).toBe('Mar 5');
  });
});

describe('format (uz)', () => {
  const norm = (s: string) => s.replace(/[  ]/g, ' ');
  it('uses Uzbek grouping and decimal separators', () => {
    setLocale('uz');
    expect(norm(formatNumber(1234567))).toBe('1 234 567');
    expect(formatPercent(42.5)).toBe('42,5%');
  });
  it('uses Uzbek compact suffixes', () => {
    setLocale('uz');
    expect(formatCompact(1234)).not.toBe('1.2K');
    expect(norm(formatCompact(1234))).toMatch(/^1,2\s?ming$/);
  });
  it('uses Uzbek duration units', () => {
    setLocale('uz');
    expect(formatDuration(65)).toBe('1 daq 5 s');
  });
  it('uses Uzbek month names in UTC', () => {
    setLocale('uz');
    expect(formatDate('2024-03-05T23:30:00Z', { month: 'short', day: 'numeric' }).toLowerCase()).toContain('mar');
    expect(formatDate('2024-03-05T23:30:00Z', { month: 'short', day: 'numeric' })).toContain('5');
  });
});
