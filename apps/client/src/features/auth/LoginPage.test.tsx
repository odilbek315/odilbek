import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { ApiError } from '@/lib/api';

let loginImpl: (v: unknown) => Promise<void> = async () => {};
const loginCalls: unknown[] = [];
// Plain function (not vi.fn) so a rejected promise is not tracked as an unhandled mock result.
const login = (v: unknown) => {
  loginCalls.push(v);
  return loginImpl(v);
};
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({ user: null, status: 'unauthenticated', login }),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <LoginPage />
    </MemoryRouter>,
  );
}

describe('LoginPage validation', () => {
  beforeEach(() => {
    loginCalls.length = 0;
    loginImpl = async () => {};
  });

  it('shows required errors and does not submit an empty form', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.map((a) => a.textContent)).toEqual(['This field is required.', 'This field is required.']);
    expect(loginCalls).toHaveLength(0);
  });

  it('shows an email format error', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    await userEvent.type(screen.getByLabelText('Password'), 'secret');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(loginCalls).toHaveLength(0);
  });

  it('submits valid values', async () => {
    
    renderPage();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'secret');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    await waitFor(() => expect(loginCalls).toEqual([{ email: 'a@b.co', password: 'secret' }]));
  });

  it('renders the server error message on failure', async () => {
    loginImpl = async () => {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    };
    renderPage();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
  });
});

describe('LoginPage language switcher', () => {
  it('offers the language switcher without the app top bar', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Language: English' })).toBeVisible();
  });
});
