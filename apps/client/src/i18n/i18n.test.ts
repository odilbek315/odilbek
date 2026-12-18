import { describe, expect, it } from 'vitest';
import { en } from './en';
import { formatMessage, t } from './index';

describe('formatMessage', () => {
  it('interpolates variables', () => {
    expect(formatMessage('Hello {name}, you have {n} items', { name: 'Ada', n: 3 })).toBe('Hello Ada, you have 3 items');
  });
  it('repeats and leaves unknown placeholders intact', () => {
    expect(formatMessage('{a} {a} {b}', { a: 1 })).toBe('1 1 {b}');
  });
  it('returns message untouched without vars', () => {
    expect(formatMessage('Plain')).toBe('Plain');
  });
});

describe('t', () => {
  it('resolves a key and interpolates', () => {
    expect(t('websites.delete.confirmBody', { name: 'My Site' })).toContain('My Site');
  });
  it('falls back to the key when missing', () => {
    // @ts-expect-error unknown key on purpose
    expect(t('does.not.exist')).toBe('does.not.exist');
  });
  it('has no empty messages', () => {
    for (const [k, v] of Object.entries(en)) expect(v, k).not.toBe('');
  });
});
