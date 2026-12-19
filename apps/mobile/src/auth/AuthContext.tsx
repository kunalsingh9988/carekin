import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  accessToken,
  loadSession,
  signInWithPassword,
  signUp as apiSignUp,
  signOut as apiSignOut,
  AuthError,
} from "../api/session";
import * as repo from "../api/repo";
import type { CurrentUser, UserRole } from "../api/types";

// A signed-in Supabase user can exist without a carekin account row (fresh
// signup before enroll) — that state needs the role picker, same as the
// web's BackendSignIn "setup" mode.
export type AuthPhase =
  | "bootstrapping"
  | "signed_out"
  | "needs_enroll"   // authenticated, no account row yet
  | "needs_profile"  // account exists, family/provider profile not created
  | "ready";

interface AuthContextValue {
  phase: AuthPhase;
  user: CurrentUser | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, role: "family" | "provider") => Promise<"signed_in" | "confirm_email">;
  enroll: (role: "family" | "provider") => Promise<void>;
  completeProfile: () => Promise<void>;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<AuthPhase>("bootstrapping");
  const [user, setUser] = useState<CurrentUser | null>(null);

  async function resolvePhase(account: CurrentUser): Promise<AuthPhase> {
    if (account.role === "family") {
      const profile = await repo.getFamilyProfile(account.id).catch(() => null);
      return profile ? "ready" : "needs_profile";
    }
    if (account.role === "provider") {
      const provider = await repo.getMyProvider(account.id).catch(() => null);
      return provider ? "ready" : "needs_profile";
    }
    return "ready"; // admin has no onboarding profile
  }

  async function refresh() {
    const token = await accessToken();
    if (!token) {
      setUser(null);
      setPhase("signed_out");
      return;
    }
    try {
      const account = await repo.authMe();
      if (!account) {
        setUser(null);
        setPhase("needs_enroll");
        return;
      }
      setUser(account);
      setPhase(await resolvePhase(account));
    } catch (e) {
      if (e instanceof AuthError) {
        setUser(null);
        setPhase("signed_out");
        return;
      }
      throw e;
    }
  }

  useEffect(() => {
    (async () => {
      try {
        await loadSession();
        await refresh();
      } catch {
        setPhase("signed_out");
      }
    })();
  }, []);

  async function signIn(email: string, password: string) {
    await signInWithPassword(email.trim(), password);
    await refresh();
  }

  async function signUp(email: string, password: string, role: "family" | "provider") {
    const result = await apiSignUp(email.trim(), password, role);
    if (result === "signed_in") await refresh();
    return result;
  }

  async function enroll(role: "family" | "provider") {
    const account = await repo.enroll(role);
    setUser(account);
    setPhase(await resolvePhase(account));
  }

  async function completeProfile() {
    if (!user) return;
    setPhase(await resolvePhase(user));
  }

  async function signOut() {
    await apiSignOut();
    setUser(null);
    setPhase("signed_out");
  }

  const value = useMemo(
    () => ({ phase, user, signIn, signUp, enroll, completeProfile, refresh, signOut }),
    [phase, user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
