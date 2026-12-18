import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// public/theme-init.js runs before the bundle (an external file: the CSP forbids inline scripts).
const source = readFileSync(path.resolve(import.meta.dirname, '../../public/theme-init.js'), 'utf8');
const run = () => new Function(source)();

afterEach(() => {
  localStorage.clear();
  document.documentElement.lang = '';
  document.documentElement.classList.remove('dark');
  vi.restoreAllMocks();
});

describe('theme-init.js', () => {
  it('sets <html lang> from the saved locale before first paint', () => {
    localStorage.setItem('pa-locale', 'uz');
    run();
    expect(document.documentElement.lang).toBe('uz');
  });
  it('ignores unknown saved values', () => {
    localStorage.setItem('pa-locale', 'xx');
    document.documentElement.lang = 'en';
    run();
    expect(document.documentElement.lang).toBe('en');
  });
  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(run).not.toThrow();
  });
});
