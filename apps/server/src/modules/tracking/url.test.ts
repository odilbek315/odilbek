import { describe, expect, it } from 'vitest';
import { extractUtm, hostOf, normalizePath } from './url';

describe('normalizePath', () => {
  it.each([
    ['https://a.com', '/'],
    ['https://a.com/', '/'],
    ['https://a.com/pricing/', '/pricing'],
    ['https://a.com/pricing?x=1#top', '/pricing'],
    ['https://a.com/a/b//', '/a/b'],
    ['https://a.com/?utm_source=x', '/'],
  ])('%s -> %s', (u, p) => expect(normalizePath(u)).toBe(p));
  it('truncates to 512', () => {
    expect(normalizePath('https://a.com/' + 'a'.repeat(900))).toHaveLength(512);
  });
});

describe('extractUtm', () => {
  it('extracts all five', () => {
    expect(extractUtm('https://a.com/?utm_source=s&utm_medium=m&utm_campaign=c&utm_term=t&utm_content=x')).toEqual({
      source: 's', medium: 'm', campaign: 'c', term: 't', content: 'x',
    });
  });
  it('nulls for missing/empty', () => {
    expect(extractUtm('https://a.com/?utm_source=&foo=1')).toEqual({
      source: null, medium: null, campaign: null, term: null, content: null,
    });
  });
});

describe('hostOf', () => {
  it('lowercases, strips www', () => {
    expect(hostOf('https://WWW.Example.com/x')).toBe('example.com');
    expect(hostOf('not a url')).toBeNull();
  });
});
