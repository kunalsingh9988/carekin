# EverKin — Project Context

EverKin is a verified elder-care and babysitting marketplace (single-city MVP).
Repo: `github.com/kunalsingh9988/carekin` · Production: `everkin-care.vercel.app`
(Vercel). Dev and production share the same Supabase project — there is no
isolated staging DB yet.

## Stack & toolchain

- pnpm `9.15.0` monorepo + Turborepo; Node `>=20`. `pnpm` may not be on PATH —
  use `corepack pnpm …`.
- `apps/web`: Next.js `16.2.10` (App Router, Turbopack), React `19.2.4`,
  Tailwind 4, Zod, react-hook-form, Leaflet, `@supabase/ssr` + `supabase-js`.
- `apps/mobile`: Expo 57 / React Native 0.86 app (React Navigation 7) — the
  services-first funnel on the same Supabase backend via `carekin_api`.
  No backend SDK: plain fetch to GoTrue + PostgREST (see its `src/api/`).
  Does NOT use frozen `packages/shared-types` — its own `src/api/types.ts`
  mirrors the real schema.
- `packages/`: `core` (business logic), `types` (Supabase-generated DB types),
  `validation` (Zod mirrors of Postgres schema), `ui-tokens` (design tokens),
  `shared-types` (frozen — archived mobile types, do not use), `supabase`
  (backend SQL).
- `archive/`: superseded architectures (`web-supabase`, `api-nestjs`,
  `infra-prisma-docker`). Historical reference only — never run their
  migrations/configs against the live project.

## Commands

```sh
pnpm install
pnpm --filter @carekin/web dev         # dev server, http://localhost:3000
pnpm --filter @carekin/web test        # vitest
pnpm --filter @carekin/web typecheck   # tsc --noEmit
pnpm --filter @carekin/web lint        # eslint
pnpm --filter @carekin/web build       # next build
pnpm --filter @carekin/mobile start    # Expo dev server (needs apps/mobile/.env)
pnpm --filter @carekin/mobile typecheck
```

Backend validation (requires owner's authenticated Supabase CLI):

```sh
supabase db query --linked --workdir packages --file supabase/tests/backend.sql
node scripts/qa-backend.mjs prepare    # then check, then ALWAYS cleanup
node scripts/qa-account-profile.mjs    # real upload/cross-account denial QA
```

## Environment

`apps/web/.env.local` (git-ignored) — currently configured and verified:

| Var | Purpose |
| --- | --- |
| `NEXT_PUBLIC_BACKEND_MODE` | `supabase` = real backend; `demo`/unset = isolated localStorage prototype |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://hjoektofktwvdlgptcrk.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | anon/publishable JWT — the ONLY Supabase key the app uses |
| `GEOAPIFY_API_KEY` | server-only; map address search + tiles via `/api/maps/*` (falls back to OSM/Photon) |
| `CRON_SECRET` | optional; Vercel-only, protects `/api/cron/keep-alive` |

`apps/mobile/.env` (git-ignored via root `.gitignore`): `EXPO_PUBLIC_SUPABASE_URL`
+ `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — same project and anon key as web.

Never put `sb_secret_…` or service-role keys in `NEXT_PUBLIC_*`,
`EXPO_PUBLIC_*`, source, or committed files — Expo inlines `EXPO_PUBLIC_*`
into the shipped bundle. Privileged keys pasted in chat must be rotated in
the Supabase dashboard.

## Backend architecture

- Supabase project `hjoektofktwvdlgptcrk` (eu-west-1). Authoritative schema is
  the numbered releases `packages/supabase/backend/001_core.sql` …
  `006_account_photos.sql`, applied via `supabase db query --file`. They are NOT
  in CLI migration history — **do not run `supabase db push/reset`** and do not
  use `packages/supabase/migrations/` or its `config.toml` (different
  architecture, test-OTP assumptions).
- ~20 app tables live in private `carekin` schema, RLS on, no direct browser
  grants. All access flows through one allowlisted SECURITY DEFINER RPC gateway
  `public.carekin_api(operation, args)` — its per-operation checks are the
  security boundary.
- Auth: email/password + Google OAuth (PKCE), both verified live. Phone OTP
  disabled. Roles are DB records, never metadata/localStorage. No admin signup
  UI — first admin is granted by SQL (see `packages/supabase/backend/README.md`).
- Storage: private buckets (`carekin-avatars`, provider docs), owner-scoped
  paths, short-lived signed reads. MIME allowlist ≠ malware scanning.
- Features implemented: real auth/sessions, family profiles + recipients +
  guardian consent, provider applications/availability/verification states,
  private document uploads, approved-only discovery, booking requests
  (server quotes, overlap exclusion, accept/decline/cancel/reschedule),
  polling chat, Active Care visit lifecycle with family-owned PIN,
  safety reports + ops queues, reviews, notifications, referrals,
  payment/payout storage (no capture).
- Dev settings: ₹300/hr, 15% commission, unpaid-visit acceptance on,
  `development_all_locations` enables global discovery (50 km cap returns when
  set false). All are test config, not commercial terms.

## Demo mode & fixtures

- `NEXT_PUBLIC_BACKEND_MODE=demo` → fully local localStorage prototype.
- 20 fictional demo providers (`demo-carekin-{caregiver,babysitter}-01..10`)
  render in `DevelopmentProviderGallery` when `SHOW_DEVELOPMENT_PROVIDERS` is
  true in `apps/web/src/lib/development-providers.ts` — **set false before
  public launch**. They are never Supabase rows and `/book` rejects their IDs.
- `apps/web/vercel.json` runs `/api/cron/keep-alive` daily (06:00 UTC) to keep
  the free-tier Supabase project from auto-pausing.

## Docs map (authoritative)

- `apps/web/docs/backend-status.md` — completion report, validation evidence,
  remaining launch work, owner action items, auth setup history.
- `packages/supabase/backend/README.md` — DB install, security model, first
  admin, local auth callback setup.
- `apps/web/docs/frontend-completion.md`, `active-care.md`, `DESIGN.md`,
  `brand-refresh.md`, `brand-image-prompts.json` — feature/brand references.
- `archive/README.md` — architecture history.

## Conventions & gotchas

- `apps/web/AGENTS.md`: this Next.js version has breaking changes — read the
  versioned docs in `node_modules/next/dist/docs/` before writing code; heed
  deprecations. Similarly `apps/mobile/AGENTS.md` → Expo v57 docs.
- Env goes in `apps/web/.env.local`, not repo root.
- Commit style: short imperative subject lines, often lowercase, conventional
  prefixes used loosely (see `git log`).
- Browser never gets privileged keys; same-origin `/api/maps/*` gateways keep
  Geoapify key server-side; address lookups use POST.
- Local Google/email auth needs Supabase Auth → URL Configuration entries:
  `http://localhost:3000/auth/callback` and
  `…/auth/callback?next=/reset-password`.

## Launch status (as of Dec 2026)

Working dev backend; NOT launch-ready. Remaining (see backend-status.md §
"Remaining engineering"): payments+payouts, recurring care subscriptions,
phone OTP, SMTP deliverability, ops/safety staffing + background checks,
security hardening (admin MFA, abuse controls, upload scanning, retention),
reliability (monitoring, backups, load tests), product decisions (city,
pricing, refund policy) and disabling demo fixtures. Supplying API keys does
not complete these.

## Session changes (2026-12-10)

- Removed all "AI-generated" overlay badges + alt/footer mentions from
  `apps/web` (marketing hero, `DevelopmentProviderGallery`, demo-provider
  page, `SupportFooter`); test now asserts the label is absent.
- Created `apps/web/.env.local`; verified live: homepage 200, keep-alive RPC
  upstream 200, Geoapify autocomplete returns real results.
- Web: services-first request → match → dispatch → reveal funnel (SQL
  release `packages/supabase/backend/009_service_requests.sql`, apply after
  008). See `apps/web/docs/backend-status.md` § "Service-request dispatch
  funnel — 10 December 2026".
- Rebuilt `apps/mobile` from stub → real Expo app on the same backend:
  email/password auth (GoTrue REST), `carekin_api` gateway, family
  services/requests/bookings/chat and provider offers/visits flows.
  Mobile is Supabase-only (no demo mode) and has no map picker — GPS or
  manual coordinates.
