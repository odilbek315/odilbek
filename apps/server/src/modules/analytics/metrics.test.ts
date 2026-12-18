import { describe, expect, it } from 'vitest';
import { averageDuration, bounceRate, conversionRate, percentage } from './metrics';

const t = (s: string) => new Date(`2026-12-18T${s}Z`);

describe('metrics', () => {
  it('no sessions -> null', () => {
    expect(bounceRate([])).toBeNull();
    expect(averageDuration([])).toBeNull();
  });
  it('bounce rate mix of 1- and 3-page sessions', () => {
    const s = [{ pageviewCount: 1 }, { pageviewCount: 3 }, { pageviewCount: 1 }];
    expect(bounceRate(s)).toBe(66.7);
    expect(bounceRate([{ pageviewCount: 3 }])).toBe(0);
  });
  it('avg duration only over multi-page sessions', () => {
    const s = [
      { pageviewCount: 1, startedAt: t('10:00:00'), lastActivityAt: t('10:00:00') },
      { pageviewCount: 3, startedAt: t('10:00:00'), lastActivityAt: t('10:01:00') },
      { pageviewCount: 2, startedAt: t('11:00:00'), lastActivityAt: t('11:00:31') },
    ];
    expect(averageDuration(s)).toBe(46); // (60+31)/2 = 45.5 -> 46
    expect(averageDuration([s[0]!])).toBeNull();
  });
  it('conversionRate and percentage', () => {
    expect(conversionRate(1, 3)).toBe(33.3);
    expect(conversionRate(5, 0)).toBe(0);
    expect(conversionRate(2, 2)).toBe(100);
    expect(conversionRate(5, 2)).toBe(250); // pure ratio, no cap
    expect(percentage(1, 8)).toBe(12.5);
    expect(percentage(1, 0)).toBe(0);
  });
});
