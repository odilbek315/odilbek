import { describe, expect, it } from 'vitest';
import { goalBody, goalFormSchema } from './schemas';

const pv = (pathPattern: string, name = 'Pricing') => ({ name, type: 'PAGEVIEW' as const, pathPattern, eventName: '' });

describe('goalBody path normalisation', () => {
  it('strips trailing slashes like stored paths, keeping root and wildcard', () => {
    expect(goalBody(pv('/pricing/'), true)).toMatchObject({ pathPattern: '/pricing' });
    expect(goalBody(pv('//'), true)).toMatchObject({ pathPattern: '/' });
    expect(goalBody(pv('/blog/*'), true)).toMatchObject({ pathPattern: '/blog/*' });
  });
});

describe('goalFormSchema', () => {
  it('accepts exact and trailing-wildcard paths', () => {
    expect(goalFormSchema.safeParse(pv('/pricing')).success).toBe(true);
    expect(goalFormSchema.safeParse(pv('/blog/*')).success).toBe(true);
    expect(goalFormSchema.safeParse(pv('/*')).success).toBe(true);
  });

  it('rejects paths without leading slash or with inner wildcard', () => {
    expect(goalFormSchema.safeParse(pv('pricing')).success).toBe(false);
    expect(goalFormSchema.safeParse(pv('')).success).toBe(false);
    const r = goalFormSchema.safeParse(pv('/a/*/b'));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual(['pathPattern']);
  });

  it('requires an event name for EVENT goals and ignores the path', () => {
    expect(goalFormSchema.safeParse({ name: 'Signup', type: 'EVENT', pathPattern: '', eventName: '' }).success).toBe(false);
    expect(goalFormSchema.safeParse({ name: 'Signup', type: 'EVENT', pathPattern: '', eventName: 'signup' }).success).toBe(true);
  });

  it('requires a name of at most 64 characters', () => {
    expect(goalFormSchema.safeParse(pv('/a', '  ')).success).toBe(false);
    expect(goalFormSchema.safeParse(pv('/a', 'x'.repeat(65))).success).toBe(false);
  });

  it('builds strict request bodies', () => {
    expect(goalBody(pv('/a'), true)).toEqual({ name: 'Pricing', type: 'PAGEVIEW', pathPattern: '/a' });
    expect(goalBody({ name: 'S', type: 'EVENT', pathPattern: '/x', eventName: 'signup' }, false)).toEqual({ name: 'S', eventName: 'signup' });
  });
});
