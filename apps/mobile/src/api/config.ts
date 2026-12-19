// EXPO_PUBLIC_* env vars are inlined at bundle time by Expo — set them in
// apps/mobile/.env (see .env.example). The mobile app talks to the SAME
// Supabase project as the web app: GoTrue for auth and the allowlisted
// public.carekin_api(operation, args) RPC for all data.
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export function supabaseConfig() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error(
      "Supabase configuration is missing. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env",
    );
  }
  return { url: SUPABASE_URL.replace(/\/$/, ""), key: SUPABASE_KEY };
}
