# Trip Planner — implementation plan (v1 web app + ChatGPT MCP)

## Context

`C:\Dev\trip-planner` is a working starter (Next 16.4 App Router, React 19, strict TS, Supabase SSR,
React Query, next-intl, Tailwind 4 + shadcn/Base UI, Vitest). It has no trip code at all: one table
(`user_preferences`), a dashboard stub, and passwordless/Google auth scaffolding. The handoff
(`trip-planner-plan/*.md`) defines a two-admin trip planner with password-protected guest sharing,
and a follow-on ChatGPT MCP. The hand-made `New_Zealand_Trip_Guide_Redacted.html` is the visual and
structural reference.

This plan turns the handoff into ordered work packages (WP) sized so each can be handed to the
implementation agent as one prompt. Each WP lists scope, files, dependencies and verification.

## Decisions already made (these override the handoff where they differ)

| Topic | Decision | Effect on the handoff |
| --- | --- | --- |
| Admin sign-in | **Google only.** Remove email code/magic link, `/sign-up`, hCaptcha, delete-account. | No password/recovery flow. |
| Admin provisioning | Both sign in with Google once after deploy; Adrian inserts their two Auth UUIDs into `app_admins` (SQL), then disables sign-up in the Supabase dashboard. | Replaces "provision out of band". A signed-in non-admin sees a generic "no access" page. |
| Signed-out behaviour | `/` = minimal branded page with **no links**. Admin URLs redirect to `/sign-in?redirectTo=…`. `/sign-in` is linked nowhere and absent from `robots.ts`/sitemap. | Handoff said `/` redirects to sign-in. |
| Hosting | **Vercel** + **hosted Supabase**. | Drop Dockerfile, Compose, reverse-proxy and trusted-proxy work. Headers are set by the app. |
| Theme and brand | Light **and** dark, system default, toggle in every shell. **TRIPS** brand kit (`docs/brand/`): `--brand` Sky Deep `#007A93` (light) / Sky `#2EE6FF` (dark). Logo, favicons, app icons and social image already in place. | New. |
| Day extras in v1 | Timeline priority chips + free-text time labels + must-see filter; per-day bookings (note + items with status); meal slots linking to several venues; theme tag, rhythm note, pace pill, overnight chip. | Extends schema, JSON and views. |
| Guide extras in v1 | Driving stops with parking tips, notes, copy-stops and map links; full accommodation details; external links on records; to-do categories, due dates, urgent flag. | Driving "legs" become ordered **stops**. |
| Expenses | Deferred. Prices stay private details. | — |
| Legacy import | **Dropped.** Canonical Trip JSON v1 only; no resource-omission preview. | Removes legacy normalisation rules in `02-TRIP-JSON.md`. |
| Real trip | After deploy, convert the HTML guide to canonical Trip JSON and import it privately. Committed fixtures stay synthetic. | Replaces the "January draft from brief". |
| Guest session | 7 days. | — |
| Guest disclosure | Stay name, area, dates, check-in/out windows, **street address and directions/pin links**; booking items as name + status only. Never: prices, booking refs, reservation links, booking detail lines/notes, personal details, private notes/to-dos. | — |

Left out of v1 unless requested (present in the HTML): expense tracker, South/North region grouping
of days, maps/KML, trip resources, print stylesheet, a per-day generic "resources" panel (covered by
links on booking items, places, walks and timeline entries). The HTML's rental-car alert,
trip-update and decision notes map to **notes with a kind** (`tip`, `warning`, `decision`).

## Material assumptions (routine defaults — say if any is wrong)

- **New dependencies** (AGENTS.md requires they be named): `next-themes`, `@node-rs/argon2`,
  `@playwright/test` (dev). M2 adds `@modelcontextprotocol/sdk`. Nothing else: guest cookies are
  signed with `node:crypto` HMAC, JSON Schema comes from Zod 4's built-in `z.toJSONSchema`, time-zone
  checks use `Intl`.
- **Reordering** uses move up/down buttons and a "move to day" select (keyboard-accessible, no
  drag-and-drop dependency).
- **IDs** are UUIDs for every entity. Import and duplicate always allocate fresh UUIDs.
- **Trip `timeZone`** (IANA) is added to trips so Travel mode can find "today" in the trip's zone.
- **Concurrency**: the trip `revision` bumps on every write. Structural writes (reorder, date range,
  delete, import/duplicate source read, MCP apply) must present the expected revision; single-record
  edits present that record's `version`; a to-do tick is last-write-wins. Conflict → HTTP 409 and a
  "this trip changed, reload" state.
- **Transactions** run in Postgres functions called by the server with the service role
  (supabase-js cannot hold a transaction). Browser code keeps going through `/api/...`.

## Architecture

### Routes (`src/app`)

| Path | Purpose |
| --- | --- |
| `/` | Signed-out: blank branded page. Admin: trip list (create, import, duplicate). Non-admin: no-access page. Replaces `/dashboard`. |
| `/sign-in` | Google button only. |
| `/trips/[tripId]/plan/…` | Editor. Sub-pages: summary (index), `itinerary`, `days/[sectionId]`, `accommodations`, `driving`, `restaurants`, `todos`, `settings` (trip settings, sharing, date range, delete), `preview` (guest preview). |
| `/trips/[tripId]/travel/…` | Read-only, same sub-pages minus `settings`/`preview`. |
| `/trips/[tripId]/export` | Route handler: canonical JSON attachment. |
| `/share/[tripId]/…` | Gate, then guest view (same sub-pages as travel). `unlock` and `lock` POST handlers nested here. |
| `/api/trips…` | `GET/POST /api/trips`; `import/preview`, `import/confirm`; `[tripId]` (GET, PATCH, DELETE); `[tripId]/changes` (typed change set); `[tripId]/duplicate`; `[tripId]/date-range/preview|confirm`; `[tripId]/share`. |

Day to-dos anchor: `/…/days/<sectionId>#todos`.

### Modules (feature-folder layout from `docs/agent-rules/project-architecture.md`)

```
src/features/trips/
  schema/        trip-document.ts (Zod v1), trip-changes.ts (typed change ops), limits.ts
  domain/        remap-ids.ts, validate-references.ts, local-time.ts, date-range.ts,
                 snapshot-to-document.ts, document-to-snapshot.ts, trip-view.ts (view model)
  api/           context.ts (requireAdmin + repos), db.ts (repository over RPCs), trip-service.ts
                 (server use-cases), service.ts / queries.ts / mutations.ts (browser)
  components/    views/ (shared read views), editor/ (Plan forms), list/, import/, settings/
  pages/         trip-list.tsx, plan-*.tsx, travel-*.tsx
src/features/share/
  api/           context.ts, db.ts, guest-session.ts (HMAC cookie), password.ts (argon2id),
                 throttle.ts, guest-projection.ts (explicit allowlist)
  components/    share-gate.tsx, share-settings.tsx, guest-download.tsx
  pages/
src/features/mcp/   (milestone 2)
```

`trip-service.ts` is the single entry point for every use-case (list, get, create, applyChanges,
previewImport/confirmImport, duplicate, previewDateRange/confirmDateRange, delete, export). Route
handlers and, later, MCP tools call only this. UI components never contain validation, projection,
data access or authorization.

One view model, three renderers: read views take `{ trip: TripView, mode: 'plan'|'travel'|'guest', basePath }`.
`TripView` for guests is produced only by `guest-projection.ts`; a type-level `GuestTripView` omits
every private field so a leak is a compile error.

### Database (`supabase/migrations/`)

Tables — every trip-owned table has `trip_id uuid not null references trips on delete cascade`,
`id uuid primary key`, `unique (trip_id, id)`, `version int`, timestamps:

- `app_admins(user_id → auth.users)`
- `trips` — slug, title, summary, status, window (`month`+optional `year`, or `start_date`/`end_date`,
  enforced by a CHECK), `time_zone`, `revision`, `created_by`.
- `trip_sections` — optional `date`, title, summary, sort_order, start/travel text, `pace`
  (relaxed|moderate|busy|travel_day|flexible), rhythm_note, theme_tag, overnight (`kind`
  place|in_transit|none + label), `booking_note` (admin-only), `driving_plan_id`, `accommodation_id`,
  `weather_place_id`, `parking_place_id`, and `details jsonb` (optional ideas, Plan B
  `{trigger,text}`, walks `[{name,grade,distance,duration,terrain,notes,link}]`, weather
  `{forecastText,forecastDate,link}`, parking text). **No IDs live inside `details`**; every
  reference is a real column. Partial unique index `(trip_id, date) where date is not null`.
- `itinerary_items` — section_id, type (flight|drive|lodging|activity|venue|meal|note), title,
  description, state (idea|tentative|confirmed), `priority` (must|flexible|optional|booked, nullable),
  `time_label` (free text), optional structured local start/end (date, time, IANA zone), location,
  links, sort_order, `accommodation_id`, `driving_plan_id`.
- `itinerary_item_places` — (item_id, place_id, sort_order): one row for a single venue/attraction,
  several for a meal slot's candidates.
- `trip_places` — name, kind (restaurant|cafe|attraction|parking|weather|other), locality, address,
  meal types, notes, links, nullable lat/lng (unused until maps).
- `trip_accommodations` — name, area, address, check-in/out dates, status + status note, check-in/out
  windows, breakfast, kitchen, parking, facilities, free-cancellation date, links (reservation =
  admin-only; directions/pin = shareable), note.
- `trip_driving_plans` — title, origin, destination, estimated travel text, distance text, notes,
  links; `trip_driving_stops` — plan_id, sort_order, label, optional flag, parking tip, optional place_id.
- `trip_booking_items` — section_id, name, status (booked_paid|booked|required|optional|no_booking|pending),
  detail (admin-only), link, sort_order.
- `trip_todo_categories` — title, subtitle, urgent, sort_order; `trip_todos` — optional section_id
  (null = trip-wide), optional category_id, title, details, status, due_date, sort_order, visibility.
- `trip_notes` — optional section_id, optional item_id, kind, text, sort_order, visibility.
- `trip_private_details` — category (price|personal|booking_reference|private_note), `fields jsonb`,
  and one nullable target column per target type (section, item, accommodation, booking item, place,
  driving plan) with a CHECK that at most one is set (none = trip-scoped).
- `trip_shares` (one per trip: enabled, password_hash, share_revision), `share_attempts` (throttle
  buckets), `trip_operations` (operation key → result, for retry-safe import/duplicate).

**Same-trip enforcement.** Every relationship is a composite foreign key
`(trip_id, x_id) references x(trip_id, id)`, for required and optional links alike (optional ones
use `on delete set null (x_id)`, Postgres 15+ column-list form). Because the child's own `trip_id` is
half of the key, a row can only point at a record in its own trip; a cross-trip ID fails at the
database regardless of what the application sends. The write functions also overwrite `trip_id` on
every incoming row with the authorised trip's ID.

**Functions** (execute granted to `service_role` only):

| Function | Transaction boundary |
| --- | --- |
| `trip_snapshot(trip_id)` | One statement → one consistent JSON snapshot incl. revision. |
| `trip_apply_changes(trip_id, expected_revision?, changes jsonb)` | All upserts/deletes/reorders of one change set + revision bump, or nothing. Tables allowlisted; row `version` checks. |
| `trip_create_from_snapshot(snapshot jsonb, op_key, actor)` | Whole new trip + children + disabled share row atomically; a repeated `op_key` returns the already-created trip. Used by create, **import** and **duplicate**. |
| `trip_delete(trip_id, expected_revision)` | Trip, all dependants and its share in one transaction (FK cascade). |
| `guest_trip_snapshot(trip_id)` / `share_lookup(trip_id)` / `share_attempt_hit(…)` | The guest service's only read path: allowlisted columns, `visibility = 'shareable'` filter applied in SQL, never touches `trip_private_details`. |

- **Import**: Zod parse → reference/ordering/date validation → `remap-ids` → preview. Confirm sends the
  remapped snapshot + op key to `trip_create_from_snapshot`.
- **Duplicate**: `trip_snapshot` (consistent read) → same `remap-ids` routine (one old→new map per
  entity type, so three days pointing at one accommodation point at one copied accommodation; any
  unresolved reference throws) → status `draft`, title "… copy" (editable), fresh share row disabled
  → `trip_create_from_snapshot` with op key. Deviation from the handoff: read and write are two
  database calls rather than one transaction; the read is still a single consistent snapshot and the
  source is never written.
- **Date range**: preview computes, from a snapshot at revision R, which days stay, which become
  undated sections (content, notes, to-dos and their links kept) and which empty days are created.
  Confirm sends that as one change set with `expected_revision = R`; a concurrent edit → 409, re-preview.
- **RLS/grants**: RLS enabled on all tables; `anon` and `authenticated` get no table grants and no
  function execute. Admin policies (`is_app_admin()`) exist as defence in depth only.

### Access-check locations

1. `src/proxy.ts` — session presence; public prefixes `/`, `/sign-in`, `/api/auth/*`, `/share/*`;
   unauthenticated `/api/*` returns **401 JSON** instead of a redirect.
2. `requireAdmin()` (new, beside `requireUser` in `src/features/auth/api/context.ts:18`) — used by
   `createTripsContext`, hence by every admin page loader, API route, mutation and the export route.
3. `routeHandler` (`src/lib/api/route-handler.ts:63`) — new same-origin check on non-GET requests
   (`Origin`/`Sec-Fetch-Site`), plus `ApiError.forbidden`/`conflict` in `src/lib/api/errors.ts`.
4. Guest: `requireGuest(tripId)` verifies cookie signature, audience, expiry, trip ID and the
   current `share_revision` on every guest page and download.
5. Database: composite FKs, grants, service-role-only functions.

## Milestone 1 — v1 web app

Each WP ends with `pnpm lint`, `pnpm lint:styles`, `pnpm typecheck`, `pnpm test`, and a docs update.

### WP1 — Specs, cleanup and auth (no dependencies)
- Copy the seven handoff files into `docs/product/` and add `docs/product/DECISIONS.md` (the table above).
- Remove: `(auth)/sign-up`, OTP routes (`api/auth/otp/**`), `email-code-form`, `captcha.tsx`,
  hCaptcha config/env, `(account)/api/account/delete`, `delete-account*`, sign-in/up links in
  `src/app/page.tsx:17` and `auth-form.tsx:220-227`, `/dashboard`. Remove `@hcaptcha/react-hcaptcha`.
- `AuthForm` → Google button only (`google-sign-in-button.tsx`, `api/auth/oauth`, `api/auth/callback`).
- Migration: `app_admins` + `is_app_admin()`. Add `requireAdmin`, no-access page, proxy changes,
  same-origin check, `robots.ts` (disallow `/api/`, `/trips/`; do not name `/sign-in`; do not
  disallow `/share/`), `sitemap.ts`, `routes.ts`. `supabase/config.toml`: Google enabled for local,
  `enable_signup` documented.
- **Verify**: unit tests for proxy rules, `requireAdmin` (admin / non-admin / signed-out / auth outage),
  same-origin rejection. Grep proves no link to `/sign-in` in rendered UI.

### WP2 — Theme and app shell (after WP1)
- `next-themes` provider in `client-providers.tsx`; `suppressHydrationWarning` on `<html>`
  (`src/app/layout.tsx:33`); `ThemeToggle` built on `segmented-control.tsx`.
- `src/styles/tokens.css`: brand tokens already follow the TRIPS kit; align neutrals with Ink
  `#0B0C10` / Paper `#F2F4F8` and add semantic tokens for pace pills, priority chips,
  note/optional/alert boxes and the timeline spine — light and dark values, contrast-checked.
  Logo, favicons, manifest and `viewport.themeColor` are done; check the logo in dark mode once the
  provider lands.
- `(app)/layout.tsx` admin shell (logo, theme toggle, sign out). Add missing primitives via shadcn:
  dropdown menu, sheet (mobile drawers), popover. Extend `/dev/theme-playground` with the new tokens.
- **Verify**: playground in both themes; no hydration warning; no flash on reload.

### WP3 — Database schema and functions (after WP1)
- Migrations for all tables, constraints, indexes, RLS, grants and functions above; `pnpm db:types`.
- `supabase/tests/*.sql` (pgTAP via `supabase test db`): cross-trip reference rejected for every
  relationship; one dated section per date; window CHECK; cascade on delete; anon / authenticated
  non-admin / authenticated admin cannot read or execute anything directly; guest snapshot never
  returns private columns or private rows.
- Scripts: `test:db`; schema drift = `pnpm db:types && git diff --exit-code src/types/database.ts`.
- **Verify** against the local stack only (`SUPABASE_TARGET=local`).

### WP4 — Trip JSON contract and pure domain (after WP3; parallel with WP2)
- `schema/trip-document.ts`: strict Zod v1 (`schemaVersion: 1`, unknown versions reported explicitly)
  covering every entity above, incl. `sensitive`. `pnpm schema:generate` writes
  `schemas/trip.v1.schema.json`; a test fails on drift.
- `domain/`: reference and ordering validation with path-specific errors that never echo values,
  real-date/range/IANA-zone/currency checks, ambiguous or nonexistent local time detection, size cap
  before parsing, guest-snapshot detection (`format: "trip-share"` → "please supply canonical Trip
  JSON"), `remap-ids`, document ⇄ snapshot mapping, date-range planner.
- Synthetic fixtures in `src/features/trips/fixtures/` (rich trip with shared accommodation across
  three days, meal slot with three venues, private details on several targets; plus invalid variants).
- **Verify**: unit tests incl. document → snapshot → document equality and remap completeness
  (no old ID survives; shared references stay shared).

### WP5 — Trip service and admin API (after WP3, WP4)
- `api/db.ts`, `api/context.ts`, `api/trip-service.ts`, route handlers under `(trips)/api/trips/**`,
  export route, browser `service.ts`/`queries.ts`/`mutations.ts` following
  `src/features/account/api/*` and `validatePathUuid` (`src/lib/api/validate.ts:63`).
- `schema/trip-changes.ts`: discriminated union of typed changes with a per-entity mutable-field
  allowlist (reused verbatim by MCP).
- **Verify**: integration tests (`*.int.test.ts`, `pnpm test:int`, local stack): two trips edited
  independently; import atomic rollback on a mid-way failure; confirm retry returns the same trip;
  duplicate isolation (edit copy's accommodation, change a to-do, delete a copied entity → original
  byte-identical); stale revision → 409; export → import → export round trip equal modulo IDs;
  non-admin and signed-out get 403/401 on every route.

### WP6 — Trip list, create, import, duplicate (after WP2, WP5)
- `/` trip list (title, dates or window, status badge), blank-trip dialog, import dialog (file →
  preview with title, dates, counts, errors/notices → confirm), duplicate dialog with editable
  "… copy" title; all open the new trip in Plan mode. Loading, empty, error/retry states. Copy in
  `messages/en/trips.json` (register in `src/i18n/messages.ts` and `next.config.ts`).
- **Verify**: RTL tests for dialogs and states; double-submit creates one trip.

### WP7 — Read views: Travel mode (after WP5; parallel with WP6)
- Shared components in `components/views/` for Summary (day rows with route, stay-change marker),
  Itinerary, Accommodations, Driving guide (collapsible cards, numbered stops, parking tips, copy
  stops, map links, `#drive-<id>` opens the card), Restaurants and cafés (grouped by day + meal slot,
  then unlinked places), Trip To-dos (categories, scope label, link to `…/days/<id>#todos`).
- Day detail in the handoff's order: Overview (title, summary, theme tag, Start/Travel/Pace pill,
  rhythm note, overnight chip) → Logistics (driving plan link, stay card, parking) → Bookings →
  Timeline (time label, priority chip, links, meal slot "see options") → To-dos → Notes & tips →
  Optional ideas → Plan B → Walking and trails → Weather. Empty optional sections hidden.
- Travel shell: phone-first, sticky bar with Overview/Days drawers, "Today" (trip time zone;
  disabled outside the trip with a reason), previous/next day, must-see highlight toggle
  (per-browser preference). No mutation controls rendered or reachable.
- **Verify**: RTL per section incl. empty states; view built from the rich fixture.

### WP8 — Plan-mode editor (after WP6, WP7)
- Same views with `mode="plan"` adding edit affordances: forms via the existing `Form`
  (`src/components/ui/form/form.tsx:93`) for trip settings, sections, items (incl. linking
  places/accommodation/driving plan, meal-slot candidates), places, accommodations, driving plans +
  stops, booking items, notes, to-dos + categories, private details; visibility switch (default
  private); move up/down and move-to-day; delete with `ConfirmationDialog`
  (`src/components/common/confirmation-dialog.tsx:24`).
- **To-dos, one record two surfaces**: Trip To-dos and the day view both read `tripQueries.detail`
  and both mutate through the same `updateTodo`/`createTodo`/`deleteTodo` change on `trip_todos`;
  the React Query cache is updated once, so both reflect it. Trip To-dos can create trip-wide or
  day-assigned tasks.
- Mode switch Plan ⇄ Travel, full export button in both modes.
- **Verify**: RTL for forms; integration test that a to-do edited from either surface is the same row.

### WP9 — Destructive flows (after WP8)
- Settings page: **date-range change** (preview dialog with old/new window, days kept, days becoming
  undated, days created → second confirmation; stale revision message) and **delete trip** (second
  confirmation requiring the trip title, stating data and share are removed).
- **Verify**: cancel leaves data untouched; out-of-range days keep content, notes, to-dos and task
  status; concurrent change invalidates the confirmation; deleted trip's admin and share URLs 404.

### WP10 — Sharing and guest view (after WP7; settings UI after WP8)
- Settings → Sharing: enable with password, copy link, rotate, disable; **guest preview** page
  rendered from `guest-projection.ts`.
- `/share/[tripId]`: generic gate (generic title/metadata, identical "unavailable" page for unknown
  and disabled shares), `unlock` (bounded input, argon2id verify, throttle by trip + source with a
  global ceiling, stored in `share_attempts`; source = Vercel's forwarded client IP), cookie
  `Secure; HttpOnly; SameSite=Lax; Path=/share/<tripId>; Max-Age=7d`, signed with
  `GUEST_SESSION_SECRET`, audience `guest`. `lock` clears it. Rotation/disable bump `share_revision`.
- Guest pages are server-rendered only (no trip data in client caches or storage). Redacted download
  built in the browser from the same projection, envelope `format: "trip-share"`.
- Headers on every `/share/*` response incl. the gate: `X-Robots-Tag: noindex, nofollow`,
  `Cache-Control: private, no-store` (set in `next.config.ts` `headers()` and in handlers).
- **Verify**: unit tests for cookie tamper/expiry/cross-trip/revision, throttle, projection allowlist;
  integration: fixture sentinel values (prices, refs, private notes, reservation links) appear in no
  guest HTML, RSC payload, metadata or download; download equals projection.

### WP11 — End-to-end acceptance (after WP9, WP10)
- Playwright against a production build + local Supabase with seeded admin sessions and synthetic
  trips (`e2e/`, `pnpm test:e2e`). Cover every row of the handoff's acceptance table that is still in
  scope: admin access and non-admin denial, trip management, duplication, modes (no edit control in
  Travel; direct write calls rejected), JSON import errors and round trip, every day section and
  guide, to-do edit from both surfaces and after a date-range move, guest access (wrong/correct
  password, throttle, lock, expiry, rotation, disable, direct URL), redaction, both themes, mobile viewport.
- Record results in `docs/verification.md`, separating local passes from live-only checks.

### WP12 — Deployment and real trip (needs live access; after WP11)
1. Supabase project: run migrations (`SUPABASE_TARGET=remote pnpm db:migrate`), Google provider
   (Google Cloud OAuth client: authorised redirect = Supabase callback), Site URL and redirect URLs
   for `https://trips.adrianmanduc.com`.
2. Vercel project: env vars (`NEXT_PUBLIC_SITE_URL`, Supabase URL + publishable key,
   `SUPABASE_SECRET_KEY`, `GUEST_SESSION_SECRET`), Node runtime, domain + DNS. Preview deployments:
   protected and never pointed at the production database.
3. Both admins sign in with Google → insert two rows in `app_admins` → **disable sign-ups** in
   Supabase → confirm a third Google account is refused.
4. Live checks: HTTPS cookies, two simultaneous admin sessions, `noindex`/`no-store` headers on
   `/share/*`, sitemap/robots, guest flow on a phone.
5. Backups: document Supabase backups for the chosen plan plus a `supabase db dump` routine; test a
   restore into a disposable project. Per-trip full JSON export is the second line.
6. `docs/operations.md`: env, admin add/remove, share password rotation, backup/restore.
7. Convert the HTML guide to canonical Trip JSON (kept out of git), validate against the schema,
   import privately, review against the HTML in both themes. Strip the leftovers the HTML still
   contains (one unredacted price) into private details.

## Milestone 2 — ChatGPT MCP (after M1 is live)

- **M2-1 Requirements check (no code).** Verify on Adrian's account: ChatGPT plan/workspace support
  for custom remote MCP connectors with **write** tools, any workspace-admin policy, action-approval
  settings, and the OAuth features ChatGPT requires (dynamic client registration, PKCE, metadata
  discovery). Verify whether Supabase Auth's OAuth 2.1 server can issue the tokens; if not, a small
  authorization server in the app is needed (decision point, changes effort).
- **M2-2 Authorization.** `/mcp` (Streamable HTTP, Node runtime) with its own bearer-token check,
  protected-resource metadata, scopes `trips:read` and `trips:write`. Token subject → Auth user →
  must be in `app_admins` **and** flagged `mcp_enabled` (Adrian only at first). Revocation by
  clearing the flag or revoking the grant. Guest cookies and admin browser sessions are not accepted here.
- **M2-3 Read tools.** `list_trips`, `get_trip`, `get_trip_day`: explicit `tripId` on every detail
  call, return stable IDs + `revision`, built from a projection that excludes private details and
  contacts by default; free text is returned as data fields, never as instructions.
- **M2-4 Preview/apply.** `preview_trip_changes` validates a `trip-changes.ts` change set (same
  schema and allowlist as the web editor; no sharing, deletion, date-range or account operations),
  resolves every ID inside the one named trip, stores `trip_change_previews(id, actor, trip_id,
  base_revision, changes, hash, expires_at)` and returns a readable diff with no write.
  `apply_trip_changes(previewId)` checks actor, trip, expiry and `revision = base_revision`, then calls
  `trip_apply_changes` once. Changed trip → "stale preview, preview again". A retried apply returns
  the recorded result (preview ID is the operation key). `trip_audit_log` records actor, trip,
  operation, revision; no sensitive values in logs.
- **M2-5 Verification.** Integration tests: unauthorised/expired/revoked tokens, read-only scope
  cannot apply, cross-trip IDs rejected at service and database, stale preview, concurrent browser
  edit, double apply. Then connect in ChatGPT against **synthetic trips** before real data (live-only).

## Verification summary

| Check | Where |
| --- | --- |
| Lint, styles, typecheck, unit tests, schema drift (DB types + JSON Schema), production build | Local, every WP |
| pgTAP constraints/grants, integration tests, Playwright | Local Supabase (Docker) |
| Google sign-in, sign-up disabled, real cookies over HTTPS, headers via Vercel, DNS, backups/restore | Live Supabase + domain |
| ChatGPT connection, approvals, write actions | Live ChatGPT account |

## Open items that need Adrian

- Google Cloud OAuth client and Supabase/Vercel/DNS access at WP12.
- M2-1 outcome decides the OAuth approach for MCP.
