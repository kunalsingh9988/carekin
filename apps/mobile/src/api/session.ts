// Supabase auth + gateway client for React Native — plain fetch, no SDK.
// The same endpoints the web app uses through supabase-js:
//   GoTrue:   POST {url}/auth/v1/signup | token?grant_type=password
//             POST {url}/auth/v1/token?grant_type=refresh_token
//             POST {url}/auth/v1/logout
//   Gateway:  POST {url}/rest/v1/rpc/carekin_api  {operation, args}
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabaseConfig } from "./config";

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number; // epoch seconds
}

const SESSION_KEY = "carekin.supabase.session";
let cached: Session | null | undefined; // undefined = not loaded yet
let refreshing: Promise<Session | null> | null = null;

export async function loadSession(): Promise<Session | null> {
  if (cached !== undefined) return cached;
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    cached = raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    cached = null;
  }
  return cached;
}

export async function storeSession(session: Session | null) {
  cached = session;
  if (session) await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else await AsyncStorage.removeItem(SESSION_KEY);
}

interface GoTrueToken {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

function toSession(t: GoTrueToken): Session {
  return { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Math.floor(Date.now() / 1000) + t.expires_in };
}

export class AuthError extends Error {}

async function gotrue<T>(path: string, body: unknown, token?: string): Promise<T> {
  const { url, key } = supabaseConfig();
  const res = await fetch(`${url}/auth/v1/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AuthError(data.error_description || data.msg || data.message || "Authentication failed.");
  return data as T;
}

export async function signInWithPassword(email: string, password: string): Promise<Session> {
  const t = await gotrue<GoTrueToken>("token?grant_type=password", { email, password });
  const session = toSession(t);
  await storeSession(session);
  return session;
}

// On success Supabase returns a session when email confirmation is disabled,
// or a bare user object when confirmation is required — detect both.
export async function signUp(email: string, password: string, role: string): Promise<"signed_in" | "confirm_email"> {
  const data = await gotrue<GoTrueToken & { access_token?: string }>("signup", {
    email,
    password,
    data: { requested_role: role },
  });
  if (data.access_token && data.refresh_token && data.expires_in) {
    await storeSession(toSession(data as GoTrueToken));
    return "signed_in";
  }
  return "confirm_email";
}

export async function resetPasswordEmail(email: string): Promise<void> {
  await gotrue("recover", { email });
}

export async function signOut(): Promise<void> {
  const session = await loadSession();
  if (session) {
    const { url, key } = supabaseConfig();
    await fetch(`${url}/auth/v1/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${session.access_token}` },
    }).catch(() => {});
  }
  await storeSession(null);
}

// Valid access token, refreshing via refresh_token when near expiry.
export async function accessToken(): Promise<string | null> {
  const session = await loadSession();
  if (!session) return null;
  if (session.expires_at - 30 > Date.now() / 1000) return session.access_token;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const t = await gotrue<GoTrueToken>("token?grant_type=refresh_token", { refresh_token: session.refresh_token });
        const next = toSession(t);
        await storeSession(next);
        return next;
      } catch {
        await storeSession(null);
        return null;
      } finally {
        refreshing = null;
      }
    })();
  }
  const next = await refreshing;
  return next?.access_token ?? null;
}

// ── carekin_api gateway ───────────────────────────────────────────────────
// Mirrors apps/web/src/lib/backend/browser.ts — every operation runs as the
// authenticated user's role inside the private carekin schema.
export async function remote<T>(operation: string, args: unknown[] = []): Promise<T> {
  const token = await accessToken();
  if (!token) throw new AuthError("Sign in to continue.");
  const { url, key } = supabaseConfig();
  const res = await fetch(`${url}/rest/v1/rpc/carekin_api`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ operation, args }),
  });
  if (res.status === 401) {
    await storeSession(null);
    throw new AuthError("Your session has expired. Sign in again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const code = data?.code;
    throw new Error(
      code === "23505"
        ? "This record already exists. Refresh to see the saved result."
        : code === "23514"
          ? "Please check the supplied details."
          : data?.message || "Something went wrong. Please try again.",
    );
  }
  if (data && typeof data === "object" && "error" in data) throw new Error(String(data.error));
  return data as T;
}
