import { describe, expect, it } from 'vitest';
import { isPlausibleDomain, parseDomainList, websiteFormSchema } from './schemas';

describe('website form validation', () => {
  it.each(['example.com', 'https://www.example.com/path?q=1', 'sub.example.co.uk', 'localhost', 'localhost:3000'])('accepts %s', (d) => {
    expect(isPlausibleDomain(d)).toBe(true);
  });
  it.each(['', 'nodot', '192.168.1.1', 'exa mple.com', '-bad.com', 'a..b'])('rejects %j', (d) => {
    expect(isPlausibleDomain(d)).toBe(false);
  });
  it('parses newline and comma separated lists', () => {
    expect(parseDomainList('a.com,\n b.com\n\n')).toEqual(['a.com', 'b.com']);
  });
  it('reports field errors', () => {
    const r = websiteFormSchema.safeParse({ name: '', domain: 'nope', allowedDomains: 'x' });
    expect(r.success).toBe(false);
    if (!r.success) {
      const f = r.error.flatten().fieldErrors;
      // Message keys; <Field> translates them in the active locale.
      expect(f.name).toEqual(['validation.required']);
      expect(f.domain).toBeDefined();
      expect(f.allowedDomains).toBeDefined();
    }
  });
});
