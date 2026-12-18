import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { detectLocale, getLocale, intlLocale, readInitialLocale, setLocale, t, LOCALE_STORAGE_KEY } from './index';
import { LocaleProvider, useLocale } from './LocaleProvider';

afterEach(() => {
  act(() => setLocale('en'));
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('detectLocale', () => {
  it('prefers a valid saved value', () => {
    expect(detectLocale('uz', 'en-US')).toBe('uz');
    expect(detectLocale('en', 'uz-UZ')).toBe('en');
  });
  it('falls back to navigator.language starting with uz', () => {
    expect(detectLocale(null, 'uz-Latn-UZ')).toBe('uz');
    expect(detectLocale(null, 'uz')).toBe('uz');
    expect(detectLocale('xx', 'UZ')).toBe('uz');
  });
  it('defaults to en', () => {
    expect(detectLocale(null, 'ru-RU')).toBe('en');
    expect(detectLocale(null, undefined)).toBe('en');
  });
});

describe('readInitialLocale', () => {
  it('reads navigator.language when nothing is saved', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('uz-UZ');
    expect(readInitialLocale()).toBe('uz');
  });
  it('prefers the saved choice', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('uz-UZ');
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    expect(readInitialLocale()).toBe('en');
  });
  it('survives a throwing localStorage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB');
    expect(readInitialLocale()).toBe('en');
  });
});

describe('setLocale', () => {
  it('switches t(), persists the choice and sets <html lang>', () => {
    setLocale('uz');
    expect(getLocale()).toBe('uz');
    expect(t('nav.settings')).toBe('Sozlamalar');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('uz');
    expect(document.documentElement.lang).toBe('uz');
    expect(intlLocale()).toBe('uz-Latn-UZ');
    setLocale('en');
    expect(document.documentElement.lang).toBe('en');
    expect(intlLocale()).toBe('en-US');
  });
  it('does not throw when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => setLocale('uz')).not.toThrow();
    expect(getLocale()).toBe('uz');
  });
});

describe('LocaleProvider', () => {
  it('re-renders plain t() callers deep in the tree without remounting them', () => {
    let mounts = 0;
    function Label() {
      useEffect(() => {
        mounts++;
      }, []);
      return <span data-testid="label">{t('nav.settings')}</span>;
    }
    // A pass-through wrapper whose children come from above: the classic bail-out trap.
    function Shell({ children }: { children: ReactNode }) {
      return <div>{children}</div>;
    }
    function Switch() {
      const { locale, setLocale: set } = useLocale();
      return (
        <button type="button" onClick={() => set(locale === 'en' ? 'uz' : 'en')}>
          {locale}
        </button>
      );
    }
    render(
      <LocaleProvider>
        <Shell>
          <Label />
          <Switch />
        </Shell>
      </LocaleProvider>,
    );
    expect(screen.getByTestId('label')).toHaveTextContent('Settings');
    act(() => screen.getByRole('button').click());
    expect(screen.getByTestId('label')).toHaveTextContent('Sozlamalar');
    expect(screen.getByRole('button')).toHaveTextContent('uz');
    expect(mounts).toBe(1);
  });

  it('does not trigger React key warnings for static sibling children', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Pass({ children }: { children: ReactNode }) {
      return <section>{children}</section>;
    }
    const Pages = () => <span>{t('nav.pages')}</span>;
    const Goals = () => <span>{t('nav.goals')}</span>;
    render(
      <LocaleProvider>
        <Pass>
          <Pages />
          <Goals />
        </Pass>
        <p>static</p>
      </LocaleProvider>,
    );
    act(() => setLocale('uz'));
    expect(screen.getByText('Sahifalar')).toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
  });

  it('useLocale works without a provider (reads the store)', () => {
    function Show() {
      return <span>{useLocale().locale}</span>;
    }
    render(<Show />);
    expect(screen.getByText('en')).toBeInTheDocument();
  });
});
