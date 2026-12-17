"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { api, getToken, setToken, clearToken } from "./api";

const AuthContext = createContext(null);
const PUBLIC = [/^\/login/, /^\/signup/, /^\/p\//];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const isPublic = PUBLIC.some((re) => re.test(path || ""));

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); return null; }
    try {
      const me = await api("/api/me");
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setReady(true));
  }, [refresh]);

  useEffect(() => {
    if (ready && !user && !isPublic) router.replace("/login");
  }, [ready, user, isPublic, router]);

  const login = (token, u) => { setToken(token); setUser(u); };
  const logout = () => { clearToken(); setUser(null); router.replace("/login"); };

  return (
    <AuthContext.Provider value={{ user, setUser, ready, login, logout, refresh }}>
      {!isPublic && (!ready || !user) ? (
        <div className="flex min-h-screen items-center justify-center text-muted-foreground">
          <span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
