import { describe, expect, it } from 'vitest';
import { AppError } from './errors';
import { resolvePeriod } from './dates';

const now = new Date('2026-12-18T10:30:00Z');
const iso = (d: Date) => d.toISOString();

describe('resolvePeriod', () => {
  it('today', () => {
    const p = resolvePeriod({ period: 'today' }, now);
    expect([iso(p.from), iso(p.to), p.interval]).toEqual(['2026-12-18T00:00:00.000Z', '2026-12-19T00:00:00.000Z', 'hour']);
  });
  it('yesterday', () => {
    const p = resolvePeriod({ period: 'yesterday' }, now);
    expect([iso(p.from), iso(p.to), p.interval]).toEqual(['2026-12-17T00:00:00.000Z', '2026-12-18T00:00:00.000Z', 'hour']);
  });
  it('7d = today and previous 6 days', () => {
    const p = resolvePeriod({ period: '7d' }, now);
    expect([iso(p.from), iso(p.to), p.interval]).toEqual(['2026-12-12T00:00:00.000Z', '2026-12-19T00:00:00.000Z', 'day']);
  });
  it('30d', () => {
    const p = resolvePeriod({ period: '30d' }, now);
    expect(iso(p.from)).toBe('2026-11-19T00:00:00.000Z');
    expect(iso(p.to)).toBe('2026-12-19T00:00:00.000Z');
  });
  it('custom', () => {
    const p = resolvePeriod({ period: 'custom', from: '2026-01-01', to: '2026-01-03' }, now);
    expect([iso(p.from), iso(p.to), p.interval]).toEqual(['2026-01-01T00:00:00.000Z', '2026-01-04T00:00:00.000Z', 'day']);
  });
  it('custom single day and exactly 366 days are valid', () => {
    expect(() => resolvePeriod({ period: 'custom', from: '2026-01-01', to: '2026-01-01' }, now)).not.toThrow();
    expect(() => resolvePeriod({ period: 'custom', from: '2025-01-01', to: '2026-01-01' }, now)).not.toThrow(); // 366 days
  });
  const bad = [
    { period: 'custom', from: '2026-02-01', to: '2026-01-01' },
    { period: 'custom', from: '2024-01-01', to: '2026-01-01' },
    { period: 'custom', from: '2026-1-1', to: '2026-01-02' },
    { period: 'custom', from: '2026-02-30', to: '2026-03-02' },
    { period: 'custom' },
    { period: 'forever' },
    {},
  ];
  it.each(bad)('rejects %j with 400 VALIDATION_ERROR', (q) => {
    try {
      resolvePeriod(q as never, now);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).status).toBe(400);
      expect((e as AppError).code).toBe('VALIDATION_ERROR');
    }
  });
  it('rejects 367 days', () => {
    expect(() => resolvePeriod({ period: 'custom', from: '2025-01-01', to: '2026-01-02' }, now)).toThrow(AppError);
  });
});
