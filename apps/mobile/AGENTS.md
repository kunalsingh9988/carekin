# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Architecture

- **Backend**: same Supabase project as `apps/web`. Auth via GoTrue REST
  (`{url}/auth/v1/*`); all data via the allowlisted gateway
  `POST {url}/rest/v1/rpc/carekin_api {operation, args}` — never direct table
  access. Client: `src/api/session.ts` (session cache, refresh, `remote()`),
  typed ops in `src/api/repo.ts`, domain types in `src/api/types.ts`
  (mirrors `apps/web/src/lib/storage/types.ts`).
- **No `@supabase/supabase-js`** — plain fetch keeps Metro + pnpm simple.
- **Env**: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  in `.env` (anon key only — `EXPO_PUBLIC_*` is inlined into the bundle).
- **Auth flow** (`src/auth/AuthContext.tsx`): session → `auth.me` →
  `needs_enroll` (role picker → `auth.enroll`) → `needs_profile` (role
  onboarding) → `ready` (role navigators).
- **Funnel** (mirrors web release 009): services catalogue → request wizard
  → `requests.*` ops → provider `offers.*` ops → booking confirmed →
  `bookings.getAssignedProvider` reveals the caretaker. Profile identity is
  never fetched before assignment.
- **Location**: `expo-location` GPS + manual coordinates
  (`src/components/LocationInput.tsx`). No map picker — Geoapify is
  server-side web only. Visit times are entered as IST (`+05:30`) —
  availability windows are evaluated in Asia/Kolkata.
- **Demo mode**: not supported — mobile requires the real backend.
- `@carekin/shared-types` is frozen legacy (old Prisma enums) — do not
  re-add it.
