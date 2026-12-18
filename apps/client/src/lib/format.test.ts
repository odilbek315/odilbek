import { describe, expect, it } from 'vitest';
import { formatDuration, formatPercent } from './format';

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
});
