import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, LOGOUT_EVENT } from '@/lib/api';
import type { User } from '@/lib/types';

/**
 * Menyimpan user yang sedang login. Token tidak ada di sini: browser menyimpannya
 * di cookie httpOnly yang tidak bisa dibaca JavaScript.
 */
interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  const clearSession = useCallback(() => {
    setUser(null);
    queryClient.clear(); // data milik user sebelumnya tidak boleh terlihat user berikutnya
  }, [queryClient]);

  // Saat aplikasi dibuka: jika cookie masih sah, sesi dipulihkan.
  useEffect(() => {
    api
      .get<User>('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    window.addEventListener(LOGOUT_EVENT, clearSession);
    return () => window.removeEventListener(LOGOUT_EVENT, clearSession);
  }, [clearSession]);

  const login = async (email: string, password: string) => {
    queryClient.clear();
    const res = await api.post<{ user: User }>('/auth/login', { email, password });
    setUser(res.user);
  };

  const register = async (input: { name: string; email: string; password: string }) => {
    queryClient.clear();
    const res = await api.post<{ user: User }>('/auth/register', input);
    setUser(res.user);
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    clearSession();
  };

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
