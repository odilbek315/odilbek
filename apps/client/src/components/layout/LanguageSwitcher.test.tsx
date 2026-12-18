import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getLocale, setLocale } from '@/i18n';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { LanguageSwitcher } from './LanguageSwitcher';

afterEach(() => {
  act(() => setLocale('en'));
  localStorage.clear();
});

describe('LanguageSwitcher', () => {
  it('shows the current language code with an accessible label', () => {
    render(<LanguageSwitcher />);
    const trigger = screen.getByRole('button', { name: 'Language: English' });
    expect(trigger).toHaveTextContent('EN');
  });

  it('is keyboard operable and switches the language in place', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <LanguageSwitcher />
      </LocaleProvider>,
    );
    screen.getByRole('button', { name: 'Language: English' }).focus();
    await user.keyboard('{Enter}');
    const uz = await screen.findByRole('menuitemradio', { name: /O'zbekcha/ });
    expect(screen.getByRole('menuitemradio', { name: /English/ })).toHaveAttribute('aria-checked', 'true');
    expect(uz).toHaveAttribute('lang', 'uz');
    await user.click(uz);
    expect(getLocale()).toBe('uz');
    expect(screen.getByRole('button', { name: "Til: O'zbekcha" })).toHaveTextContent('UZ');
    expect(localStorage.getItem('pa-locale')).toBe('uz');
  });
});
