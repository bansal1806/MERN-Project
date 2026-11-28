import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { disconnectSocket } from '../services/socket';
import { AuthContext } from './contexts';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/auth/me')
      .then((data) => active && setUser(data.user))
      .catch(() => active && setUser(null))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const saveSession = useCallback((nextUser) => setUser(nextUser), []);

  const refreshUser = useCallback(async () => {
    const data = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      disconnectSocket();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, saveSession, refreshUser, logout }),
    [user, loading, saveSession, refreshUser, logout],
  );

  return <AuthContext.Provider value={value}>{!loading && children}</AuthContext.Provider>;
}
