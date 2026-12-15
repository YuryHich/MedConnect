import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { clearSession, fetchMe, getStoredUser, getToken, saveSession, saveUser } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (getToken() ? getStoredUser() : null));
  const [sessionNote, setSessionNote] = useState('');

  const signIn = useCallback((token, nextUser) => {
    saveSession(token, nextUser);
    setSessionNote('');
    setUser(nextUser);
  }, []);

  const signOut = useCallback((note = '') => {
    clearSession();
    setSessionNote(note);
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) return null;
    const fresh = await fetchMe();
    saveUser(fresh);
    setUser(fresh);
    return fresh;
  }, []);

  // Роль и привязка карточки могли измениться, пока вкладка была закрыта
  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    const onUnauthorized = (event) => {
      setUser(null);
      setSessionNote(event.detail || 'Сеанс завершён, войдите снова');
    };
    window.addEventListener('medconnect:unauthorized', onUnauthorized);
    return () => window.removeEventListener('medconnect:unauthorized', onUnauthorized);
  }, []);

  const value = useMemo(() => ({
    user,
    isAdmin: user?.role === 'admin',
    isDoctor: user?.role === 'doctor',
    sessionNote,
    signIn,
    signOut,
    refresh,
    setUser: (next) => { saveUser(next); setUser(next); },
  }), [user, sessionNote, signIn, signOut, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
