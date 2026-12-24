"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AUTH_LOGOUT_EVENT, errorMessage } from "@/services/api";
import * as authService from "@/services/auth.service";
import type { LoginResponse, User } from "@/types";

type LoginResult =
  | { success: true; user: User }
  | { success: false; message: string }
  | { success: false; twoFactorTicket: string }; // admin: ask for the authenticator code next

interface AuthContextValue {
  user: User | null;
  // false until the saved session has been read from localStorage (only possible in the
  // browser); protected pages wait for it so a logged-in user isn't sent to /login
  ready: boolean;
  login: (username: string, password: string) => Promise<LoginResult>;
  verifyTwoFactor: (ticket: string, code: string) => Promise<LoginResult>;
  // Saves tokens and user from a login-shaped response (login, 2FA verify, 2FA enable)
  startSession: (data: LoginResponse) => void;
  logout: () => Promise<void>;
  updateUser: (fields: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const readStoredUser = (): User | null => {
  const stored = localStorage.getItem("user");
  if (!stored || stored === "undefined") return null;
  try {
    return JSON.parse(stored) as User;
  } catch {
    return null;
  }
};

const clearStoredSession = () => {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  localStorage.removeItem("user");
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // localStorage only exists in the browser, so the session is restored after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(readStoredUser());
    setReady(true);

    // Session expired or revoked: the API client already cleared storage
    const handleForcedLogout = () => setUser(null);
    window.addEventListener(AUTH_LOGOUT_EVENT, handleForcedLogout);
    return () => window.removeEventListener(AUTH_LOGOUT_EVENT, handleForcedLogout);
  }, []);

  const startSession = ({ access, refresh, user: userData }: LoginResponse) => {
    localStorage.setItem("access_token", access);
    localStorage.setItem("refresh_token", refresh);
    localStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);
  };

  const login = async (username: string, password: string): Promise<LoginResult> => {
    try {
      const data = await authService.login(username, password);
      if ("two_factor_required" in data) return { success: false, twoFactorTicket: data.ticket };
      startSession(data);
      return { success: true, user: data.user };
    } catch (err) {
      return { success: false, message: errorMessage(err, "Invalid username or password") };
    }
  };

  const verifyTwoFactor = async (ticket: string, code: string): Promise<LoginResult> => {
    try {
      const data = await authService.verifyTwoFactor(ticket, code);
      startSession(data);
      return { success: true, user: data.user };
    } catch (err) {
      return { success: false, message: errorMessage(err, "That code is not right.") };
    }
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    try {
      // Blacklists the refresh token on the server
      if (refreshToken) await authService.logout(refreshToken);
    } catch (err) {
      console.warn("Server logout could not blacklist the refresh token.", err);
    } finally {
      clearStoredSession();
      setUser(null);
    }
  };

  const updateUser = (fields: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...fields };
      localStorage.setItem("user", JSON.stringify(updated));
      return updated;
    });
  };

  return <AuthContext.Provider value={{ user, ready, login, verifyTwoFactor, startSession, logout, updateUser }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
