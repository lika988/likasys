import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { api, clearToken, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Kontrollo sesionin ekzistues në hapje
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!getToken()) {
        if (alive) setLoading(false);
        return;
      }
      try {
        const res = await api('/api/auth/me');
        if (alive) setUser(res.user);
      } catch {
        clearToken();
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const login = useCallback(async (username, password) => {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const setup = useCallback(async ({ fullName, username, password }) => {
    const res = await api('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ fullName, username, password }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, setup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
