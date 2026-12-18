import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, refreshAccessToken, setAccessToken, setUnauthorizedHandler } from './api';

export interface User {
  id: string;
  email: string;
  name: string;
  createdAt?: string;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: { email: string; password: string; name: string }) => Promise<void>;
  logout: () => Promise<void>;
  /** Replace the cached user (e.g. after a profile update). */
  setUser: (user: User) => void;
  /** Drop the session locally without calling the server (e.g. after account deletion). */
  clearSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthResponse {
  user: User;
  accessToken: string;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUserState] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUserState(null);
    setStatus('unauthenticated');
    // Cancel first so in-flight requests of the old user cannot repopulate the cache.
    void queryClient.cancelQueries().finally(() => queryClient.clear());
  }, [queryClient]);

  // Boot: try to restore the session from the refresh cookie.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let token: string | null = null;
      try {
        token = await refreshAccessToken();
      } catch {
        // Transient failure (5xx/network): treat as logged out locally; the refresh cookie is untouched,
        // so a reload restores the session once the server is back.
      }
      if (cancelled) return;
      if (!token) {
        setStatus('unauthenticated');
        return;
      }
      try {
        const me = await apiFetch<User>('/api/users/me');
        if (cancelled) return;
        setUserState(me);
        setStatus('authenticated');
      } catch {
        if (!cancelled) clearSession();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  // If a refresh fails mid-session, send the user back to login.
  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const establish = useCallback((res: AuthResponse) => {
    setAccessToken(res.accessToken);
    setUserState(res.user);
    setStatus('authenticated');
  }, []);

  const login = useCallback(
    async (input: { email: string; password: string }) => {
      establish(await apiFetch<AuthResponse>('/api/auth/login', { method: 'POST', body: input }));
    },
    [establish],
  );

  const register = useCallback(
    async (input: { email: string; password: string; name: string }) => {
      establish(await apiFetch<AuthResponse>('/api/auth/register', { method: 'POST', body: input }));
    },
    [establish],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      /* logging out locally is what matters */
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, register, logout, setUser: setUserState, clearSession }),
    [user, status, login, register, logout, clearSession],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
