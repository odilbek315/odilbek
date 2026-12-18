import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ProfilePage } from './ProfilePage';
import { setAccessToken, setUnauthorizedHandler } from '@/lib/api';

const clearSession = vi.fn();
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'a@b.co', name: 'Ada' },
    status: 'authenticated',
    setUser: () => {},
    clearSession,
  }),
}));

describe('ProfilePage change password', () => {
  const fetchMock = vi.fn();
  const onUnauth = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    clearSession.mockClear();
    onUnauth.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    setAccessToken('tok');
    setUnauthorizedHandler(onUnauth);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setUnauthorizedHandler(null);
    setAccessToken(null);
  });

  it('shows the wrong-password error inline and keeps the user logged in', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>,
    );
    await userEvent.type(screen.getByLabelText('Current password'), 'wrongpass');
    await userEvent.type(screen.getByLabelText('New password'), 'brandnew123');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'brandnew123');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Current password is incorrect')).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1)); // no refresh, no retry
    expect(onUnauth).not.toHaveBeenCalled();
    expect(clearSession).not.toHaveBeenCalled();
  });
});
