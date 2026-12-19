import { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/index.js';
import { tokenStore } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      if (!tokenStore.get()) {
        setLoading(false);
        return;
      }
      try {
        const me = await authApi.me();
        if (active) setUser(me);
      } catch {
        tokenStore.clear();
      } finally {
        if (active) setLoading(false);
      }
    }

    loadUser();

    const onUnauthorized = () => setUser(null);
    window.addEventListener('pulseops:unauthorized', onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('pulseops:unauthorized', onUnauthorized);
    };
  }, []);

  const login = async (email, password) => {
    const { token, user: u } = await authApi.login({ email, password });
    tokenStore.set(token);
    setUser(u);
  };

  const signup = async (name, email, password) => {
    const { token, user: u } = await authApi.signup({ name, email, password });
    tokenStore.set(token);
    setUser(u);
  };

  const logout = () => {
    tokenStore.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
