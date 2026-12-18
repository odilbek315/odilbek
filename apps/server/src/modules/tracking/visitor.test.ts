import { describe, expect, it } from 'vitest';
import { computeVisitorId } from './visitor';

const S = 'x'.repeat(32);
describe('computeVisitorId', () => {
  it('is deterministic, 32 hex chars', () => {
    const a = computeVisitorId(S, 'w1', '1.2.3.4', 'UA');
    expect(a).toBe(computeVisitorId(S, 'w1', '1.2.3.4', 'UA'));
    expect(a).toMatch(/^[0-9a-f]{32}$/);
  });
  it('differs per website, ip, ua and secret', () => {
    const base = computeVisitorId(S, 'w1', '1.2.3.4', 'UA');
    expect(computeVisitorId(S, 'w2', '1.2.3.4', 'UA')).not.toBe(base);
    expect(computeVisitorId(S, 'w1', '1.2.3.5', 'UA')).not.toBe(base);
    expect(computeVisitorId(S, 'w1', '1.2.3.4', 'UB')).not.toBe(base);
    expect(computeVisitorId('y'.repeat(32), 'w1', '1.2.3.4', 'UA')).not.toBe(base);
  });
  it('does not contain the raw ip', () => {
    expect(computeVisitorId(S, 'w1', '1.2.3.4', 'UA')).not.toContain('1.2.3.4');
  });
});
