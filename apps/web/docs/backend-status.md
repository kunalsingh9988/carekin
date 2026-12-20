# EverKin backend completion report

## Complete admin dashboard — 20 December 2026

SQL release `packages/supabase/backend/011_admin_dashboard.sql` (apply after
010) adds three admin-gated ops inside `carekin.extra_api`:
`admin.listServiceRequests` (funnel view — every request with per-status
offer tallies, broad area only), `admin.listSettings`, and
`admin.updateSetting` (allowlisted keys: `hourly_rate_paise`,
`commission_percent`, `offer_window_seconds`, `coverage_open_everywhere`,
`coverage_areas_json`, with per-key validation).

Web additions: `/admin/requests` (funnel health), `/admin/settings` (live
pricing/matching/coverage editor), an "Open requests" stat card and
Requests/Settings links on the operations dashboard and navbar. Demo mode
mirrors all three ops; the demo coverage probe reads the same `settings`
store the Settings page edits, so flipping `coverage_open_everywhere` in the
console changes `services.checkCoverage` end to end.

## Location coverage probe — 11 December 2026

The request wizard now checks service coverage as soon as the family pins a
location, telling them whether the service reaches it before sign-in. SQL
release `packages/supabase/backend/010_coverage_check.sql` (apply after 009)
adds a public `services.checkCoverage` op inside `carekin.matching_api`
(before the auth gate, like `services.getQuote`) — it returns a coarse
`{available, area}` and never provider data.

- Building phase: `coverage_open_everywhere` ships `'true'` → every location
  answers available. **Deployment flip**: set it `'false'` and populate
  `coverage_areas_json` with `[{name, latitude, longitude, radius_km}]` —
  then only points inside a configured area pass.
- Web wizard blocks Continue on `available:false`; a failed probe is
  advisory (fail-open) since matching still re-checks server-side. Mobile
  wizard mirrors it (`repo.checkCoverage`).
- Demo mode mirrors both branches via `carekin:coverageSettings`
  (`{openEverywhere, areas}`) so the restricted phase can be QA'd locally.

## Service-request dispatch funnel — 10 December 2026

Family-facing provider discovery is replaced by services-first request →
match → dispatch → reveal. A family chooses a service and visit slot; the
backend offers the request to eligible caretakers and the first valid
acceptance confirms the booking. Only then does the caretaker's
family-facing profile unlock.

- SQL release `packages/supabase/backend/009_service_requests.sql` (apply
  after 008). Adds `carekin.service_requests` + `carekin.service_offers`
  (RLS, no direct grants), `bookings.pending_scheduled_at`, and the
  `carekin.matching_api` gateway behind `public.carekin_api`. New ops:
  `services.getQuote`, `requests.*`, `offers.*`,
  `bookings.getAssignedProvider`.
- Matching rules, server-enforced and mirrored in demo mode: approved
  providers of the requested service, coordinates valid, full-slot
  availability (Asia/Kolkata), no overlapping visit, and haversine distance
  ≤ 10,000 m inclusive. The old 50 km discovery setting and the
  development all-locations switch never widen this radius.
- `requests.create` dedupes on `(family_id, request_key)`; `offers.accept`
  locks provider then request, re-verifies approval/service/10 km/slot at
  commit, and relies on the bookings exclusion constraint for the final
  overlap race. Lazy expiry resolves stale requests on every gateway read.
- Provisional development configuration: `offer_window_seconds=1800`
  (`carekin.settings`); demo `RESPOND_AFTER_MS=15s` simulates the caretaker
  response so localStorage exercises the same transitions. The production
  response window is an owner decision.
- v1 gateway patches (same technique as 007): `listApprovedProviders` and
  `getProviderPublic` are provider/admin only; provider-scoped review reads
  are assigned-family/provider/admin only; `bookings.createBooking` is
  admin-only; family booking projections strip `provider_id` until the
  booking is assigned; rescheduling is now a caretaker-approved proposal
  (`pending_scheduled_at`) that revalidates slot + radius; providers may
  cancel confirmed visits; `care_api` hides provider identity and sources
  the visit address from the matched request until assignment.
- Web: `/services` catalogue + detail, `/request/[slug]` wizard (details →
  sign-in → recipient/consent → server quote → submit), `/request/[slug]/consent`,
  `/family/requests/[id]` tracker + `/edit`, `/provider/offers` list +
  detail. `/search`, `/providers/[id]`, `/book/*` redirect into the funnel
  without revealing a caretaker. Rebooking prefills service + recipient
  into a fresh request.
- Legacy `requested` bookings keep the old provider-accept path and are
  treated as pending requests — they never expose a caretaker early.
- Verified: 132 vitest tests (new `requests.test.ts` covers the 10 km
  boundary, eligibility exclusions, accept races, decline exhaustion,
  expiry, withdrawal, visibility scoping and consent), tsc, ESLint and the
  production build. Demo-mode walkthrough exercised family request →
  finding → confirmed → assigned-caretaker reveal, the provider's
  offer/booking surfaces, a zero-match request (exact unavailable copy +
  retry actions) and withdrawal.
- Mobile: `apps/mobile` rebuilt as an Expo (React Native) client on the
  same backend — GoTrue email/password auth, the same `carekin_api`
  gateway, family services/requests/bookings/chat and provider
  offers/visits tabs. Supabase-only (no demo mode); no map picker, GPS or
  manual coordinates. iOS Metro bundle verified (`expo export`); not yet
  run on-device.
- The SQL release is authored but **not yet applied** to the linked
  project — apply 009 via the SQL editor as an explicit release step. The
  mobile app only works against a project that has 009 applied.

## Address selection — 7 November 2026

Live validation is pending: the deployed address gateway received HTTP 401
from Geoapify with the configured credential. Address suggestions and map
tiles are not yet verified working. The owner must correct the saved key or
its access restrictions, then redeploy and repeat the real map/pin tests.
The coordinate-only fallback remains available. Unit tests are not proof of
a successful provider connection.

- With server-only `GEOAPIFY_API_KEY` configured, the shared location picker offers GPS → reverse-geocoded address, debounced address suggestions, a real Leaflet map with a fixed centre pin, separate optional flat/landmark inputs and explicit confirmation. Opening the picker discloses Geoapify requests; no map loads merely from viewing a saved profile.
- Cancellation preserves the parent form. Confirmation updates coordinates and family/booking/account address text only in the current form; the existing save/continue action persists it. Provider applications retain their existing coordinate-based service-area schema rather than adding a public home-address field.
- Search/GPS/movement cancel stale requests. The chosen pin is never silently snapped to a reverse-geocoder's nearest building. Accuracy remains device-dependent; flat/floor details require user input. Old city/manual-coordinate controls remain under advanced options, and stay available if maps are not configured.
- Same-origin EverKin address/tile gateways keep the Geoapify key out of client bundles. Address queries use POST rather than browser URLs; tile responses are cached. Per-instance abuse guards are best-effort, not a distributed global quota; Geoapify's global account limits remain authoritative. Free quota/provider failures are handled; no paid plan was selected. Required Geoapify, OpenStreetMap and OpenMapTiles attribution remains visible. Real-device/map validation results must be distinguished from mocked unit tests.

## Account profile and private photos — 6 November 2026

- `/account` is a signed-in, role-aware profile for families, providers and administrators. The header shows a Google portrait, private uploaded portrait or initials. Role/account ID remain server-owned; editable metadata cannot grant access.
- Account display name and an explicitly unverified optional contact number persist in Auth metadata. Family name/address/location use the existing owner-authorized family API; professional name/bio/radius use the existing provider API. Consent, availability and verification stay in their dedicated workflows.
- Camera capture (with explicit browser permission) and JPG/PNG/WebP upload support local preview, discard and explicit save. Images are decoded/re-encoded, resized to at most 1,024px, and original EXIF metadata is not uploaded. Input limit: 5 MB / 40 megapixels. Private `carekin-avatars` bucket and owner-only folder policies are in `006_account_photos.sql`.
- Portraits use expiring signed reads, not public URLs. Removing a photo falls back to initials. These portraits are not public provider identity evidence. Email/phone verification states are never inferred from editable metadata.
- `node scripts/qa-account-profile.mjs` checks real owner upload/read, cross-account denial, public denial, metadata persistence and protection of the server-owned role using disposable accounts; it removes its own synthetic test records afterward. Camera hardware remains a device-permission-dependent check.

Date: 4 November 2026. Scope: implement as much as safely possible with the
existing Supabase project, without buying SMS, payments or other services.

## Overall status

**A real development backend is implemented and applied to Supabase. The
website is not yet ready to accept real care bookings or payments.**

No real customers, caregivers, identity documents or payment transactions were
seeded. Existing localStorage demo data is not migrated; it must never become
real provider verification, review or financial history.

## Completed

| Area | Implemented behavior |
| --- | --- |
| Authentication | Real email/password sign-in and signup, Google OAuth with PKCE, confirmation resend, password recovery/reset UI, cookie-session refresh and logout. Google login, first enrollment and session persistence verified live on 6 November. Public email delivery still needs sender configuration and mailbox verification (see below). Demo login/role switching disabled in backend mode. |
| Authorization | Private account roles, protected routes, database-enforced ownership checks and role gates; no public administrator signup. |
| Families | Persistent profiles, elder/child recipients, recorded guardian checkbox consent and consent withdrawal with upcoming-visit cancellation/contact restriction. |
| Providers | Persistent applications, editable public profile, weekly availability, pending/approved/rejected state and verification history. |
| Documents | Actual private PDF/JPEG/PNG uploads, owner path restrictions, metadata tied to stored files, short-lived owner/admin viewing links. |
| Discovery | All locations open for development testing; approved-only directory and reviews across locations, with a 100-result limit. Public responses omit phone, exact coordinates and account IDs. No fake providers appear in backend mode. |
| Booking | Single-visit development requests, server-owned quotes, availability checks in India time, duplicate protection, database overlap exclusion, provider accept/decline, cancellation and rescheduling. |
| Chat | Shared persisted messages for authorized participants; sender derived from session, contact restrictions enforced on reads/writes, basic send-rate limit. UI uses polling, not WebSocket Realtime. |
| Active Care | Server-side visit phases/timestamps, family-owned arrival PIN, failed-PIN lockout, provider check-in, checklist, care brief/address windows, checkout request/family confirmation and safe return. |
| Safety | Private reports, evidence snapshot, severity escalation, visit interruption/contact restriction and operations assignment/review audit. No emergency dispatch. |
| Reviews | One real review per completed booking, authored by its family; rating aggregation. |
| Operations | Provider review, booking/user views, dispute queues/resolution, persistent support queue/resolve and private safety-case handling. |
| Notifications/referrals | Persisted in-app notifications and referral attribution. No SMS/email delivery or automatic monetary referral credit. |
| Financial safeguards | Payment/payout storage and authorized reads; no browser payment capture or fake payout run. Unpaid development visits cannot create payout balances. |
| Data security | RLS on all application tables, no direct browser table grants, restricted RPC gateway and private Storage policies; no privileged key in app code. |

## Validation and limitations of evidence

- Frontend/business/auth suite: 69 tests passed, including location validation,
  cross-continent discovery, callback exchange,
  cancellation/expiry/network errors, safe return URLs and public role hints.
- TypeScript checking, ESLint and the optimized Next.js production build passed.
- Transactional SQL integration/security suite passed against the actual linked
  project, including cross-account denial and private upload metadata RLS.
- Real Supabase Auth password login and authenticated PostgREST RPC passed with
  a disposable QA identity; no session token was logged.
- Browser tested family enrollment/onboarding and cloud-persisted profile and
  recipient display. A family account attempting `/admin` was redirected to
  its own dashboard. This is browser QA, not physical-device validation or a
  comprehensive three-role end-to-end launch certification.
- No real confirmation email, SMS, payment, refund, payout, emergency response
  or third-party background check has been performed.
- Security Advisor retains three warnings: two intentional SECURITY DEFINER
  gateway exposures and disabled leaked-password protection. The gateway is a
  deliberate authorization boundary but still needs independent review.
- Database scripts are versioned, but CLI migration-history reconciliation and
  automated schema deployment are pending. Historical schema/config is not used.

## Remaining engineering before launch

1. **Payments and payouts:** provider choice, server-created orders, signed and
   idempotent webhooks, capture/refund reconciliation, cancellation fees,
   payout/KYC onboarding, retries, audit trail and test-to-live controls.
2. **Recurring care:** subscription billing, scheduled visit generation,
   provider conflicts, pause/cancel effects, renewal failures and notifications.
3. **Phone OTP:** select/configure a delivery provider and integrate the real
   sign-in/verification flow, including abuse protection. Fixed test codes must
   never authenticate arbitrary production accounts. Email/password and Google
   OAuth do not require an SMS provider.
4. **Email deliverability:** configure SMTP and exact auth redirect URLs; test
   real signup confirmation, recovery and transactional messages. Built-in
   Supabase mail is restricted and low-volume, not a public launch sender.
5. **Operations and safety:** background-check vendor/manual evidence standards,
   real staff admin accounts, support response process, escalation ownership,
   emergency procedures, masked calling and trusted-contact notifications.
6. **Security/privacy hardening:** administrator MFA, comprehensive abuse/CAPTCHA
   controls, upload malware scanning, retention/deletion/export workflows,
   signed URL review, data-region suitability, independent authorization audit
   and resolved/accepted security advisories.
7. **Reliability:** production monitoring/error reporting, backups and restore
   drill, scheduled jobs, orphan-upload cleanup, pagination/load testing,
   concurrent booking tests and failure/retry handling across integrations.
8. **Product readiness:** finalize commercial prices/service hours/refund policy,
   remove unsupported marketing claims, onboard genuine providers, complete
   multi-user/device/accessibility testing and separate staging from production.

These are a mix of unfinished implementation and owner/business decisions.
Supplying API keys alone does not complete them.

## What the owner needs to provide/do

1. Rotate/revoke the privileged Supabase keys previously posted in chat. Do not
   paste replacements into messages; this application does not need them.
2. The first administrator account has been assigned after email confirmation.
   Keep administrator credentials private and enable MFA before launch.
3. Add the chosen development callback URLs in Supabase Authentication and
   provide/configure a sender for reliable email testing. No Twilio upgrade is
   required to keep developing with email/password.
4. Decide launch city, service radius, operating hours, actual prices/commission,
   cancellation/refund rules and guardian-consent/privacy requirements.
5. When ready for paid services, connect payment/SMS providers through their
   dashboards or secret environment settings, and complete their required
   account/business verification. Do not share passwords or OTPs in chat.
6. Supply genuine provider applications and decide who reviews them and responds
   to safety reports. Software cannot substitute for that operational work.

## Release boundary

On 4 November, the owner approved replacing the public demo at
`https://carekin-web.vercel.app` with the Supabase-backed version. Production
uses the same existing Supabase project as the development preview; these
environments do not yet have isolated databases. Only public Supabase client
configuration is needed in Vercel. Demo login and demo provider records are
not available in backend mode. Payments remain disabled and the development
warning remains visible. Publishing on the main domain does not make the
service launch-ready; the requirements above still apply. See the task handoff
for the verified deployment result.

## Email and Google sign-in setup (4 November)

- Email and Google are enabled in the live Supabase project's public Auth
  settings; phone is disabled. Backend-mode login does not request phone OTP.
- The Google OAuth client was configured for the separate Fill-it-up project.
  Added EverKin's authorized redirect URI
  `https://hjoektofktwvdlgptcrk.supabase.co/auth/v1/callback` and JavaScript origin
  `https://carekin-web.vercel.app`, preserving the existing Fill-it-up entries.
  Google Cloud confirmed the save; the live Google button now reaches account
  selection instead of `redirect_uri_mismatch`.
- Corrected Supabase's Site URL from `http://localhost:3000` to
  `https://carekin-web.vercel.app` and added the production callback allowlist
  `https://carekin-web.vercel.app/auth/callback**`. Supabase confirmed both saves.
  Local development and Vercel previews need their own explicit callback entries
  before OAuth/email links are tested on those origins.
- Continuing the live Google flow exposed a second configuration fault. The
  Supabase Auth log at 23:05:53 India time reported
  `oauth2: "invalid_client" "The provided client secret is invalid."`.
  Google no longer allows retrieving this client's existing secret. The owner
  must add a secret and enter it directly in Supabase's Google provider settings;
  retain the old Google secret because another application shares this client.
  Never commit, log or send the replacement secret in chat.
- After the owner reported saving a new secret, the live retest at 23:39:15
  still returned Google's `invalid_client` / invalid client secret error
  (Supabase log `c6ca86a4-e443-461b-8170-e9db56aa5c4f`). Google login remains
  blocked; the credential must belong to the configured OAuth client, not
  another Google client/project. Provider errors now have a separate safe
  message instead of being mislabeled as expired email-confirmation links.
- New Google users choose family/provider after their first successful login;
  existing users retain their database role. A URL hint never grants admin.
- The callback preserves safe internal booking destinations and routes expired
  or cancelled links back to a recovery-capable sign-in screen. It is not cached.
- On 6 November, after the owner saved the matching Google client secret,
  live Google sign-in succeeded through the PKCE callback and a verified session.
  The first-time account was enrolled as family and reached `/family/onboarding`;
  a reload restored that session. No care profile/address was entered. The
  family session was redirected away from `/admin` to its own dashboard.
- The owner-provided screenshot exposed the newly saved Google secret. Rotate
  that new secret and update Supabase directly; preserve the older shared
  secret. Never store either value in the repository or status reports.
- Authentication hardening: logout now waits for Supabase and reports failures
  without pretending the user is signed out; password reset checks for a valid
  session before showing its form and provides a clear missing/expired-session
  recovery path. Automated session tests cover success, pending sign-out,
  sign-out failure, and unauthenticated access.
- Email signup/sign-in, resend and recovery implementations were reviewed;
  existing-password login no longer applies the new-signup minimum length
  before Supabase can validate an existing account's password.
  valid, cancelled and expired callback paths have automated coverage. This
  is not proof of real email delivery or a real password change. Arbitrary
  public email signup/confirmation/reset delivery still requires a configured
  sender and mailbox tests. Phone OTP remains disabled, not simulated or
  bypassed. Google sign-in does not use the SMTP service.
- Main-site promotion was explicitly approved by the owner, including replacing
  demo records with real Supabase records and keeping payments disabled.

## All-location development access (4 November)

### Fictional provider catalog (6 November)

- Owner approved 10 fictional caregivers plus 10 fictional babysitters, shown
  across every location for development testing. IDs are
  `demo-carekin-caregiver-01` through `-10` and
  `demo-carekin-babysitter-01` through `-10`.
- Search displays a separate demo gallery; every card and detail page states
  "Demo profile—not a verified real provider". Existing AI-generated care
  scenes are illustrative, not identity portraits. No invented ratings,
  reviews, screening outcomes, prices or real availability are attached.
- These are source-controlled preview fixtures, **not Supabase provider rows,
  login accounts, documents or approved applications**. The real approval
  query and its count remain separate and unchanged.
- `/demo-providers/[id]` pages are noindex. The booking layout blocks direct
  links to any `demo-carekin-` booking step, and `createBooking` rejects the
  same IDs before contacting Supabase or writing local storage. No fake
  UUID/provider records were inserted into the real booking database.
- Disable `SHOW_DEVELOPMENT_PROVIDERS` in
  `src/lib/development-providers.ts` before a public service launch.

Location request hardening (6 November): the shared family/provider picker
requests a fresh device fix, then retries a temporary
failure once with a fresh high-accuracy request (15 + 20 second acquisition
timeouts). Permission denial is never retried or bypassed. Errors distinguish
denied permission, unavailable services, timeout, unsupported browsers and
insecure contexts, with browser/device recovery instructions. Cancel and manual
selection invalidate pending results, and selecting a fallback clears stale
errors. No IP-location service, external geocoder or fixed-city fallback was
added. Automated device responses and rendered recovery states are tested;
physical device positioning and the owner's OS permissions remain unverified.

Follow-up location UX: a successful device request now displays "Device location
detected", six-decimal coordinates, accuracy (when available), capture time and
a refresh action. Approximate city-centre and manual results are distinguished
from device results. `/location-check` is a public, noindex diagnostic page
using the identical shared picker, with no profile writes or remote geocoder.
The provider phone prefill now accepts only valid phone values; Google/email
identities no longer populate an email address into that required phone field,
and session refresh does not overwrite a phone field the user has edited.

At the owner's request, the Bengaluru-only presentation and nearby discovery
limit have been removed for development. Arbitrary city/area searches and city
pages are accepted; suggested cities are shortcuts, not a whitelist. Approved
providers across locations can be browsed without granting geolocation access.
Distances are shown only for recognized city centres and labelled accordingly.
New family/provider profiles can use GPS anywhere, a suggested city centre, or
manually entered valid coordinates; denied GPS no longer assigns Koramangala.
The backend change is `005_all_locations.sql`, controlled by the private
`development_all_locations` setting. A global test directory does not guarantee
local provider availability. Payments and provider approval rules are unchanged.

## Domain rename to everkin-care.vercel.app

With the EverKin rebrand the Vercel project `carekin-web` was renamed to
`everkin-web`. `everkin-web.vercel.app` itself was already claimed by an
unrelated project (the `.vercel.app` namespace is global), so
`everkin-care.vercel.app` was added as the production domain instead;
`carekin-web.vercel.app` remains assigned alongside it. Required auth-side
updates — the old domain stops receiving callbacks once released:

- Supabase Auth → URL Configuration: Site URL `https://everkin-care.vercel.app`,
  redirect allowlist `https://everkin-care.vercel.app/auth/callback**`.
- Google OAuth client (Fill-it-up project): JavaScript origin
  `https://everkin-care.vercel.app` (Supabase redirect URI unchanged).
- GitHub repo website link, if set.
