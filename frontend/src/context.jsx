import { createContext, useContext, useState, useCallback } from 'react';
const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } });
  const [flash, setFlash] = useState(null);
  const login = (token, u) => { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(u)); setUser(u); };
  const logout = () => { localStorage.clear(); setUser(null); };
  const notify = useCallback((type, message) => { setFlash({ type, message }); window.scrollTo(0, 0); }, []);
  return <Ctx.Provider value={{ user, login, logout, flash, setFlash, notify }}>{children}</Ctx.Provider>;
}
