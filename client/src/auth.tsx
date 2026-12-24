import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "./api/client";
import type { User } from "./types";

export interface Session {
  token: string;
  user: User;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
  adopt: (session: Session) => void; // used after the email-code login
}

const KEY = "krikbuzz.session";
const AuthContext = createContext<AuthContextValue | null>(null);

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function writeSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the session just lasts until reload */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession);

  const save = useCallback((s: Session | null) => {
    writeSession(s);
    setSession(s);
  }, []);

  // Drop a token the server no longer accepts
  useEffect(() => {
    if (!session) return;
    api<{ user: User }>("/api/auth/me", { token: session.token }).then(
      (r) => save({ token: session.token, user: r.user }),
      (e) => {
        if (e instanceof ApiError && e.status === 401) save(null);
      }
    );
    // only on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      login: async (email, password) => {
        const r = await api<Session>("/api/auth/login", { method: "POST", body: { email, password } });
        save({ token: r.token, user: r.user });
      },
      signup: async (email, password, name) => {
        const r = await api<Session>("/api/auth/signup", { method: "POST", body: { email, password, name } });
        save({ token: r.token, user: r.user });
      },
      logout: () => save(null),
      adopt: (s) => save(s),
    }),
    [session, save]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}