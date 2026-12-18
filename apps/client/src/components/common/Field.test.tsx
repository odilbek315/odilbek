import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { renderWithLocale } from '@/test/renderWithLocale';
import { setLocale } from '@/i18n';
import { loginSchema } from '@/features/auth/schemas';
import { Field } from './Field';

afterEach(() => act(() => setLocale('en')));

describe('Field errors', () => {
  it('translates message-key errors and follows a locale switch', () => {
    renderWithLocale(() => (
      <Field label="Email" error="validation.required">
        <input />
      </Field>
    ));
    expect(screen.getByRole('alert')).toHaveTextContent('This field is required.');
    act(() => setLocale('uz'));
    expect(screen.getByRole('alert')).toHaveTextContent("Bu maydon to'ldirilishi shart.");
  });

  it('shows plain (server) messages as-is', () => {
    render(
      <Field label="Email" error="Email already in use (custom)">
        <input />
      </Field>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Email already in use (custom)');
  });
});

describe('schemas', () => {
  it('emit message keys, not pre-translated text', () => {
    const r = loginSchema.safeParse({ email: '', password: '' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe('validation.required');
  });
});
