import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PasswordInput, PasswordStrength, passwordStrength } from './PasswordInput';

describe('PasswordInput', () => {
  it('toggles visibility with an accessible button', async () => {
    render(<PasswordInput aria-label="Password" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('passwordStrength', () => {
  it('rates longer, more varied passwords higher', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('abcdefgh')).toBe(1);
    expect(passwordStrength('abcdefgh1234')).toBe(2);
    expect(passwordStrength('Abcdefgh1234')).toBe(3);
    expect(passwordStrength('Abcdefgh12!$')).toBe(4);
  });

  it('renders a text label, not just colour', () => {
    render(<PasswordStrength value="Abcdefgh12!$" />);
    expect(screen.getByText('Password strength: Strong')).toBeInTheDocument();
  });
});
