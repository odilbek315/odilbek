import { describe, expect, it } from 'vitest';
import { buildSnippet, generateTrackingId, isHostAllowed, normalizeDomain } from './domain';

describe('normalizeDomain', () => {
  it('normalizes scheme, case, www, path, query, port', () => {
    expect(normalizeDomain('https://www.Example.com/path:')).toBe('example.com');
    expect(normalizeDomain('  HTTP://Blog.Example.com:8080/a?b=c#d ')).toBe('blog.example.com');
    expect(normalizeDomain('example.com')).toBe('example.com');
  });
  it('accepts localhost', () => {
    expect(normalizeDomain('localhost')).toBe('localhost');
    expect(normalizeDomain('http://localhost:3000')).toBe('localhost');
  });
  it('rejects IPs, dotless names, empty, too long, junk', () => {
    for (const bad of ['127.0.0.1', 'http://10.0.0.1:80', '[::1]', 'http://[::1]:3000/', 'intranet', '', '   ', 'exa mple.com', 'a'.repeat(250) + '.com', 'javascript:alert(1)', '-bad.com', 'a..com']) {
      expect(() => normalizeDomain(bad), bad).toThrow();
    }
  });
});

describe('isHostAllowed', () => {
  const site = { domain: 'example.com', allowedDomains: ['shop.test.org'] };
  it('allows exact and subdomains', () => {
    expect(isHostAllowed('example.com', site)).toBe(true);
    expect(isHostAllowed('blog.example.com', site)).toBe(true);
    expect(isHostAllowed('A.B.Example.com', site)).toBe(true);
    expect(isHostAllowed('shop.test.org', site)).toBe(true);
    expect(isHostAllowed('x.shop.test.org', site)).toBe(true);
  });
  it('rejects lookalikes and others', () => {
    expect(isHostAllowed('evil-example.com', site)).toBe(false);
    expect(isHostAllowed('example.com.evil.io', site)).toBe(false);
    expect(isHostAllowed('test.org', site)).toBe(false);
    expect(isHostAllowed('', site)).toBe(false);
    expect(isHostAllowed('localhost', site)).toBe(false);
  });
  it('localhost only when explicitly listed', () => {
    expect(isHostAllowed('localhost', { domain: 'example.com', allowedDomains: ['localhost'] })).toBe(true);
    expect(isHostAllowed('localhost', { domain: 'localhost', allowedDomains: [] })).toBe(true);
  });
});

describe('tracking id + snippet', () => {
  it('matches format and is random', () => {
    const a = generateTrackingId();
    expect(a).toMatch(/^pa_[A-Za-z0-9]{16}$/);
    expect(generateTrackingId()).not.toBe(a);
  });
  it('builds snippet without double slashes', () => {
    const s = buildSnippet('pa_abcdefghijklmnop', 'https://a.example.com/');
    expect(s).toBe(
      '<script defer data-site-id="pa_abcdefghijklmnop" data-api="https://a.example.com/api/track" src="https://a.example.com/tracker.js"></script>',
    );
  });
});
