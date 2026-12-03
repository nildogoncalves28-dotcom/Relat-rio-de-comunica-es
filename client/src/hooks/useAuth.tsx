import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../services/api';
import type { User } from '../types/report';

interface Ctx { user: User | null; loading: boolean; login: (e: string, p: string, code?: string) => Promise<void>; logout: () => Promise<void> }
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get<{ user: User }>('/auth/me').then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setLoading(false)); }, []);
  const login = useCallback(async (email: string, password: string, code?: string) => { setUser((await api.post<{ user: User }>('/auth/login', { email, password, code })).user); }, []);
  const logout = useCallback(async () => { await api.post('/auth/logout'); setUser(null); }, []);
  return <AuthCtx.Provider value={{ user, loading, login, logout }}>{children}</AuthCtx.Provider>;
}
