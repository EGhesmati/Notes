import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

export interface User {
  id: number;
  name: string;
  isAdmin?: boolean;
}

interface AuthContextValue {
  isLoggedIn: boolean;
  isOffline: boolean;
  user: User | null;
  signIn: (name: string, passcode: string) => Promise<void>;
  signUp: (name: string, passcode: string) => Promise<void>;
  continueOffline: () => void;
  signOut: () => void;
  updateUser: (patch: Partial<User>) => void;
  refreshToken: (token: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getToken(): string | null {
  try {
    return localStorage.getItem("token");
  } catch {
    return null;
  }
}

function getUser(): User | null {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(getToken);
  const [user, setUser] = useState<User | null>(getUser);
  const isOffline = token === "offline";

  useEffect(() => {
    try {
      if (token) {
        localStorage.setItem("token", token);
      } else {
        localStorage.removeItem("token");
      }
    } catch {
      // ignore storage errors
    }
  }, [token]);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem("user", JSON.stringify(user));
      } else {
        localStorage.removeItem("user");
      }
    } catch {
      // ignore storage errors
    }
  }, [user]);

  // Re-fetch the user profile on mount so isAdmin reflects the DB (skip in offline mode).
  useEffect(() => {
    if (!token || token === "offline") return;
    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setUser(data.user ?? data);
      })
      .catch(() => {
        /* ignore network errors — keep cached user */
      });
  }, [token]);

  const signIn = useCallback(async (name: string, passcode: string) => {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, passcode }),
      });
    } catch {
      throw new Error("Could not reach the server. Check your connection or continue offline.");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 400) {
        throw new Error(err.error || "Invalid name or passcode.");
      }
      throw new Error(err.error || "Sign in failed. Please try again.");
    }
    const data = await res.json();
    try {
      localStorage.removeItem(`notes-${data.user.id}`);
    } catch {
      // ignore
    }
    setToken(data.token);
    setUser(data.user);
  }, []);

  const signUp = useCallback(async (name: string, passcode: string) => {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, passcode }),
      });
    } catch {
      throw new Error("Could not reach the server. Check your connection or continue offline.");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (res.status === 409) {
        throw new Error(err.error || "That name is already taken.");
      }
      throw new Error(err.error || "Could not create account. Please try again.");
    }
    const data = await res.json();
    setToken(data.token);
    setUser(data.user);
  }, []);

  const continueOffline = useCallback(() => {
    const offlineUser: User = { id: 0, name: "offline" };
    try {
      localStorage.setItem("token", "offline");
      localStorage.setItem("user", JSON.stringify(offlineUser));
    } catch {
      // ignore
    }
    setToken("offline");
    setUser(offlineUser);
  }, []);

  const signOut = useCallback(() => {
    // Only clear remote user caches; keep local offline device notes intact.
    if (user && !isOffline) {
      try {
        localStorage.removeItem(`notes-${user.id}`);
      } catch {
        // ignore
      }
    }
    setToken(null);
    setUser(null);
  }, [user, isOffline]);

  const updateUser = useCallback((patch: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const refreshToken = useCallback((nextToken: string) => {
    setToken(nextToken);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        isLoggedIn: !!token,
        isOffline,
        user,
        signIn,
        signUp,
        continueOffline,
        signOut,
        updateUser,
        refreshToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
