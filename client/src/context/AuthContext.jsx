import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loading } from '../components/Feedback';
import { api } from '../services/api';
import { disconnectSocket } from '../services/socket';
import { hasSignedInBefore, rememberSignIn } from '../utils/signInHint';
import { AuthContext } from './contexts';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expectsSession] = useState(hasSignedInBefore);
  const changedSinceLoad = useRef(false);

  useEffect(() => {
    let active = true;
    const isCurrent = () => active && !changedSinceLoad.current;
    api
      .get('/auth/me')
      .then((data) => {
        if (!isCurrent()) return;
        rememberSignIn(true);
        setUser(data.user);
      })
      .catch((error) => {
        if (isCurrent() && error.status === 401) rememberSignIn(false);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const saveSession = useCallback((nextUser) => {
    changedSinceLoad.current = true;
    rememberSignIn(true);
    setUser(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    const data = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      changedSinceLoad.current = true;
      rememberSignIn(false);
      disconnectSocket();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, saveSession, refreshUser, logout }),
    [user, loading, saveSession, refreshUser, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {loading && expectsSession ? (
        <div className="main-container">
          <Loading label="Signing you back in. This can take up to a minute if the server was asleep." />
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}
