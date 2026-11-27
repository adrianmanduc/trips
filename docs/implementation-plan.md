# TRIPS — implementation plan (v1 web app, ChatGPT MCP, Maps)

## Context

`C:\Dev\trip-planner` is a working starter (Next 16.4 App Router, React 19, strict TS, Supabase SSR,
React Query, next-intl, Tailwind 4 + shadcn/Base UI, Vitest). It has no trip code at all: one table
(`user_preferences`), a dashboard stub, and passwordless/Google auth scaffolding. The handoff
(`docs/product/*.md`) defines a two-admin trip planner with password-protected sharing,
and a follow-on ChatGPT MCP. The hand-made `New_Zealand_Trip_Guide_Redacted.html` is the visual and
structural reference.

This plan turns the handoff into ordered work packages (WP) sized so each can be handed to the
implementation agent as one prompt. Each WP lists scope, files, dependencies and verification.

## Decisions already made (these override the handoff where they differ)

| Topic | Decision | Effect on the handoff |
| --- | --- | --- |
| Admin sign-in | **Google only.** Remove email code/magic link, `/sign-up`, hCaptcha, delete-account. | No password/recovery flow. |
| Admin provisioning | Both sign in with Google once after deploy; Adrian creates the workspace (`create_workspace`) and adds the second member (`workspace_members`) with SQL, then disables sign-up in the Supabase dashboard. | Replaces "provision out of band". A signed-in account in no workspace sees a generic "no access" page. |
| Tenancy | **Workspaces from the start** (decided before WP6, with a possible SaaS in mind). Every trip belongs to a workspace; members have role `owner` or `admin` (both all permissions in v1); every trip function and the trips repository are scoped to the caller's workspace, and another workspace's trip is "not found". v1 has one workspace per person and no switcher. | The handoff had a global `app_admins` allowlist; it is migrated into one workspace. |
| Signed-out behaviour | `/` is the branded home page with a **Continue with Google** button (2026-11-27; it had no links before). Admin URLs redirect to `/sign-in?redirectTo=…`. After Google, `/api/auth/callback` lets a workspace member in; any other Google account (or one Supabase refuses because sign-ups are off) is signed straight back out and returned to `/?error=no_access`, which shows "Not authorized" above the button. A cancelled or failed sign-in returns to `/?error=auth_callback`. No page is for crawlers (2026-11-27): `robots.txt` asks every bot to fetch nothing, there is no sitemap, every response sends `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex`, and the root metadata says noindex too. A URL someone links to publicly could still appear as a bare address without content, since a blocked page's noindex is never read; nothing on the site links out to its pages. | Handoff said `/` redirects to sign-in. |
| Hosting | **Vercel** + **hosted Supabase**. | Drop Dockerfile, Compose, reverse-proxy and trusted-proxy work. Headers are set by the app. |
| Theme and brand | Light **and** dark, system default, toggle in every shell. **TRIPS** brand kit (`docs/brand/`): `--brand` Sky Deep `#007A93` (light) / Sky `#2EE6FF` (dark). Logo, favicons, app icons and social image already in place. | New. |
| Day extras in v1 | Timeline priority chips + free-text time labels + must-see filter; per-day bookings (note + items with status); meal slots linking to several venues; theme tag, rhythm note, pace pill, overnight chip. | Extends schema, JSON and views. |
| Guide extras in v1 | Driving stops with parking tips, notes, copy-stops and map links; full accommodation details; external links on records; to-do categories, due dates, urgent flag. | Driving "legs" become ordered **stops**. |
| Expenses | Deferred. Prices stay private details. | — |
| Trip resources | A **Resources** page per trip: a short ordered list of external links with a title (v1 use: one Google Drive folder link). Admins manage it in Plan mode. Visible to admins and **Full trip** viewers; Highlights viewers don't get the page or its navigation entry. Built as a generic link list so files, uploads or other kinds can be added later. | Handoff deferred trip resources. |
| Legacy import | **Dropped.** Canonical Trip JSON v1 only; no resource-omission preview. | Removes legacy normalisation rules in `02-TRIP-JSON.md`. |
| Real trip | After deploy, convert the HTML guide to canonical Trip JSON and import it privately. Committed fixtures stay synthetic. | Replaces the "January draft from brief". |
| Share links | A trip can have **several share links**, each with its own URL (`/share/<linkId>`), name only you see (e.g. "Parents", "Travel buddies"), password and **access level**. v1 ships two access levels, **Full trip** and **Highlights**; more can be added later without schema changes beyond an enum value. Links are created disabled-by-default per trip, and rotated, disabled or deleted individually. See [Access model](#access-model). | Handoff had one share per trip at `/share/<tripid>`. |
| Viewer session | 7 days per link, per browser. Rotating, disabling or changing a link's access level ends its sessions. | — |
| Full trip access level | Sees **everything** in the trip, unredacted: prices, booking references and reservation links, personal details, private notes and private to-dos. View only. Never sees admin operations: share links and passwords, audit data, account data. | New. |
| Level names | Admins see the levels as **Full trip** (`full`) and **Highlights** (`highlights`), named after what the link shows, not who gets it. Viewers never see a level name or any sign that content was left out. | — |
| Highlights access level | Sees shareable content only: stay name, area, dates, check-in/out windows, **street address and directions/pin links**; booking items as name + status only. Never: prices, booking refs, reservation links, booking detail lines/notes, personal details, private notes/to-dos. View only. | Was the single "guest" view. |
| Modes are views, not permissions | **Plan** and **Travel** are two layouts of the same trip. Every viewer (admins and both link levels) can switch between them. What a person can do comes only from their access level, never from the mode: admins edit in Plan mode (edit controls appear only there) and **tick to-dos in either mode**; link viewers are read-only in both. | Handoff tied Plan to admins and made Travel fully read-only. |
| **Mobile first** | The phone is the **primary** device, for Travel mode and for quick Plan edits on the go. Every screen is designed and accepted at 375px width first, then scaled up. See [Mobile-first principles](#mobile-first-principles). | The handoff asked for "mobile-friendly"; this makes mobile the acceptance baseline for every UI work package. |
| To-do completion | Admins can mark to-dos done or not done **in both Plan and Travel mode** (status only; adding, editing, moving and deleting are Plan-mode editing). Link viewers cannot change to-dos at any access level in v1; a future access level can allow it. | Handoff said every to-do control is read-only in Travel. |
| Travel opens on today | When the trip is in progress, opening Travel mode (admins and link viewers alike) lands on **today's day**, with a "Today" marker in the day list. Before or after the trip, or for an undated trip, it opens the Summary. A "Today" button stays available while the trip is in progress. Share links open in Travel mode by default. Each day is read on its own clock: its time zone (v6) or the trip's. Today is the earliest dated day whose date is today on its own clock, so an overnight flight stays on its travel day until that day ends where it started; before the trip the first day's clock counts, after it the last day's. Now / Next reads a day's times on its zone, and due to-dos follow the travellers' current clock. | Makes the handoff's "surface the current day" the default landing behaviour. |
| MCP parity | Every capability is built as a trip-service use-case plus a typed change operation, never as UI-only logic, so the MCP milestone can expose it. In particular, to-do completion and "today's day" must be reachable from MCP. | Extends `06-CHATGPT-MCP.md`. |

Left out of v1 unless requested (present in the HTML): expense tracker, South/North region grouping
of days, maps/KML (Milestone 3, prepared for from the start), print stylesheet, a per-day generic
"resources" panel (covered by links on booking items, places, walks and timeline entries). The HTML's rental-car alert,
trip-update and decision notes map to **notes with a kind** (`tip`, `warning`, `decision`).

## Material assumptions (routine defaults — say if any is wrong)

- **New dependencies** (AGENTS.md requires they be named): `next-themes`, `@node-rs/argon2`,
  `@playwright/test` (dev). M2 adds `@modelcontextprotocol/sdk`. Nothing else: share-link cookies are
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
- **Ticking a to-do** is an optimistic update: the checkbox flips at once, the request runs in the
  background, and a failure rolls it back with a retry toast. It is last-write-wins (no revision
  check) and records who completed it and when. Reading a trip offline is in v1 (see "On the
  road", slice 3); queueing changes made with no signal is **not**, and can be a later PWA phase.

## Access model

One pipeline decides what anyone sees and may do, whether they arrive through the web app, a share
link or (later) MCP. Adding an audience means adding data to it, not new code paths.

```
request → resolve Viewer → permissions(viewer) → authorize(action) → load → project(view, viewer) → render
```

- **Viewer** (`src/features/access/viewer.ts`): who is asking, as a discriminated union.
  - `{ kind: "member", userId, workspaceId, role }` from a Supabase session plus
    `workspace_members` (`resolveMemberViewer` in `src/features/access/server/`).
  - `{ kind: "link", linkId, tripId, workspaceId, accessLevel }` from a verified share-link cookie (WP10).
  - Reserved for later, not built in v1: named viewer accounts, and `{ kind: "mcp", … }` for M2
    (resolves to a member with scopes).
- **Permissions** are a fixed, code-defined vocabulary: `trip.view`, `trip.viewPrivate`,
  `todo.setStatus`, `trip.edit`, `trip.create`, `trip.share.manage`, `trip.export.full`, `trip.delete`,
  `places.lookup` (looking places up with Google, which is billed: workspace roles only).
- **Roles and access levels** map to permission sets in one registry (`src/features/access/permissions.ts`):

  | Role or access level | Permissions |
  | --- | --- |
  | workspace `owner`, `admin` | all |
  | `full` (Full trip) | `trip.view`, `trip.viewPrivate` |
  | `highlights` (Highlights) | `trip.view` |

  A future level or role is one registry entry plus one enum value, for example `full_helper`
  (`full` + `todo.setStatus`) or an `editor` role without `trip.delete`. Nothing else changes.
- **`authorize(viewer, permission, tripId)`** is the only per-trip authorization check, and
  `authorizeMember(viewer, permission)` the check for workspace-level actions (list, create, import).
  Every route handler, server page loader, trip use-case and MCP tool calls them. A link viewer is
  always scoped to its own `tripId`; a member is scoped to their workspace by the repository and the
  database functions, so neither can reach another workspace's trip.
- **Visibility tiers on content.** Notes, to-dos, resources and other optional-visibility records carry
  `visibility` = `shareable` | `private` (default `private`). Private details (prices, booking
  references, personal details, private notes), reservation links and booking detail lines are
  always tier `private`. The projection keeps a record when the viewer holds the permission for its
  tier: `trip.view` → `shareable`, `trip.viewPrivate` → `private`. A third tier (e.g. `admin_only`
  with a matching permission) can be added later the same way.
- **Projection** (`src/features/trips/domain/project-trip.ts`): `projectTrip(trip, permissions)`
  builds the view model from an explicit allowlist per tier and drops member-only operational data
  (share links, password hashes, audit fields) for every link viewer. `SharedTripView` is a separate
  type without private fields or resources, so leaking one into the Highlights view is a compile
  error. The result says `content: "complete" | "shareable"`, never a level name. The
  Highlights path also reads through a database function that never selects private columns or rows
  (defence in depth); the Full trip path reads the full snapshot and projects it.
- **No visible gaps.** A viewer must never be able to tell that anything was left out, and never
  sees the name of their access level. Projected views contain no "private" or "hidden"
  placeholders, locked or greyed-out sections, empty section headers, "N more" or "3 of 5" counts
  that include hidden records, or navigation entries for sections they cannot see (for example
  Resources for Highlights viewers). Copy shown to viewers is neutral: "Shared by Adrian & …", never
  "limited view". Pages are designed so the Highlights view reads as a complete trip.
- **Modes never enter this pipeline.** `mode` is a view parameter; the UI asks `can(permission)` to
  decide which controls to render, and the server re-checks every write regardless of mode.

## Designing for maps now

Maps ship in Milestone 3 (embedded Google Maps with custom, day-coloured markers in the style of
Wanderlog). v1 does not render a map, but it must not need reworking when maps arrive:

- **One source of map data.** Every location (restaurants, cafés, attractions, stays, parking,
  weather towns, driving origins, stops and destinations, airports) is a `trip_places` row,
  referenced by ID from the record that uses it. No record keeps its own private copy of
  coordinates. A marker in Milestone 3 = a place + its context (day, order within the day, kind,
  status).
- **Capture coordinates when they are free.** Place forms accept a Google Maps link; when the link
  contains coordinates or a place ID, store them (`coordinate_source = maps_url`). Imported Trip JSON
  may carry `lat`/`lng`/`googlePlaceId` (the real trip's HTML guide already has many coordinate
  pins). Nothing in v1 requires coordinates.
- **Day colours from day one.** A fixed palette of day colours (`--day-1` … `--day-10`, cycling,
  light and dark, contrast-checked against white text) is assigned by day order. Day badges in
  lists stay neutral (a plain number disc, decided in WP7 polish); Milestone 3 uses the colours for
  markers and route lines, and the map legend ties them to day numbers.
- **Place-kind icons from day one.** One icon per place kind (lucide), used in v1 lists and cards and
  reused inside the custom markers.
- **Layouts leave room for a map.** Desktop Plan and Travel layouts are a list column that can sit
  beside a sticky map panel; on phones the bottom bar has space for a **Map** tab, and the day view
  can host a collapsible map strip above the timeline. In v1 those regions are simply absent.
- **Privacy carries over.** Coordinates are projected with the record they belong to: a Highlights
  map can only show markers for things the Highlights view shows.
- **Google terms to respect** (verify at M3-1): store Google `place_id`s freely, but treat
  coordinates fetched from the Places API as cacheable only temporarily; coordinates you type, paste
  or import are your own data.

## Mobile-first principles

The app is used mostly on phones, often outdoors, one-handed and on weak mobile data. These rules
apply to **every** UI work package (WP6–WP10) and are part of its definition of done.

- **Design at 375px first.** Build and review each screen at 375×812, then 390, 430, tablet and
  desktop. No horizontal scrolling at any width; long names, addresses and URLs wrap
  (`wrap-anywhere min-w-0`).
- **Thumb reach.** Primary navigation and the actions used most in Travel mode (day picker,
  previous/next day, Today, to-do ticks) sit in a bottom bar or within the lower half of the screen.
  Respect safe areas (`env(safe-area-inset-*)`) for notched phones and home-screen mode.
- **Touch targets** are at least 44×44px with at least 8px between them; checkboxes have a
  full-row tap area, not just the box.
- **Readable outdoors.** Body text at least 16px on phones, contrast at least 4.5:1 in both themes,
  important status (booked, must-see, pace) shown with text and not colour alone.
- **Fast on weak connections.** Server-render the trip views; keep client JavaScript to interactive
  parts; show skeletons, not spinners on blank pages; no layout shift when data arrives. Lighthouse
  mobile performance and accessibility of at least 90 on the day view.
- **Phone-friendly patterns.** Dialogs become full-height bottom sheets on phones; forms use
  the right mobile keyboards (`inputmode`, `type="date"`/`time`) and save without losing input when
  the screen locks; long lists use sticky section headers; tap-to-copy for addresses and booking
  references (members and Full trip viewers); links open maps and phone apps directly.
- **Installable.** The manifest, icons and theme colour are in place; "Add to Home Screen" must open
  the app full-screen and keep the session.
- **Plan mode on a phone too.** Quick edits (fix a time, add a note, tick or add a to-do) must be
  comfortable on a phone. Heavier editing may be easier on desktop but must still work on mobile.
- **Verification.** Every UI work package is checked in a 375px viewport in both themes, and
  Playwright (WP11) runs its main flows on a mobile device profile first and desktop second.

## Architecture

### Routes (`src/app`)

| Path | Purpose |
| --- | --- |
| `/` | Signed-out: blank branded page. Admin: trip list (create, import, duplicate). Non-admin: no-access page. Replaces `/dashboard`. |
| `/sign-in` | Google button only. |
| `/trips/[tripId]/plan/…` | Admin, Plan layout with edit controls. Sub-pages: summary (index), `itinerary`, `days/[sectionId]`, `accommodations`, `driving`, `restaurants`, `todos`, `settings` (Resources, Save for offline, trip settings, share links, date range, delete; `resources` redirects here), `preview/[accessLevel]` (what a Full trip or Highlights viewer sees). |
| `/trips/[tripId]/travel/…` | Admin, Travel layout. Same content sub-pages; to-do ticks only, no edit controls. `settings` holds only Resources (read-only) and Save for offline. |
| `/trips/[tripId]/export` | Route handler: canonical JSON attachment. |
| `/share/[linkId]` | Generic password gate. After unlock it redirects into the viewer's Travel layout. `unlock` and `lock` POST handlers nested here. |
| `/share/[linkId]/travel/…`, `/share/[linkId]/plan/…` | Link viewer, both layouts, read-only, content projected for the link's access level. Same content sub-pages as admins (no `settings`, no `preview`); Full trip links keep `resources` as its own page. |
| `/api/trips…` | `GET/POST /api/trips`; `import/preview`, `import/confirm`; `[tripId]` (GET, PATCH, DELETE); `[tripId]/changes` (typed change set); `[tripId]/todos/[todoId]/status` (PUT, done/open; used from both modes); `[tripId]/duplicate`; `[tripId]/date-range/preview|confirm`; `[tripId]/share-links` (GET, POST) and `[tripId]/share-links/[linkId]` (PATCH name/level/enabled, POST `rotate`, DELETE). |

The same page components render both route trees: admins and link viewers differ only in the
`Viewer` they resolve to. Day to-dos anchor: `/…/days/<sectionId>#todos`. The Travel root
(`/trips/[tripId]/travel` or `/share/[linkId]/travel`) redirects to today's day while the trip is in
progress, otherwise renders the Summary. The mode switch keeps the current page (day N in Travel ↔
day N in Plan).

### Modules (feature-folder layout from `docs/agent-rules/project-architecture.md`)

```
src/features/trips/
  schema/        trip-document.ts (Zod v1), trip-changes.ts (typed change set, no column names),
                 requests.ts, limits.ts (client-safe)
  domain/        remap-ids.ts, validate-trip-document.ts, parse-trip-document.ts, local-time.ts,
                 date-range.ts (pure plan), project-trip.ts (allowlists per visibility tier),
                 current-day.ts (resolveTripDay(trip, now) → before | during {sectionId} | after | undated),
                 slug.ts, summary.ts
  server/        (server-only) context.ts (member viewer + workspace-scoped service), use-cases.ts,
                 repository.ts (RPCs, scoped by workspace), errors.ts, limits.ts,
                 persistence/ (document ⇄ snapshot, change-set columns, date-range operations,
                 in-memory apply used to validate every write)
  api/           service.ts / queries.ts / mutations.ts (browser only)
  fixtures/      synthetic trips for tests
  components/    views/ (shared views: layout = plan | travel, controls gated by can()),
                 editor/ (Plan forms), list/, import/, settings/
  pages/         trip-list.tsx, trip-page.tsx (one page per sub-page, used by both route trees)
src/features/access/
  viewer.ts, permissions.ts (permission vocabulary, role and access-level registry), authorize.ts,
  server/resolve-viewer.ts (generic: never imports trips)
src/features/share/
  api/           service.ts / queries.ts / mutations.ts (browser: managing a trip's links)
  schema/        requests.ts (create, update, new password)
  domain/        passphrase.ts (suggested passwords)
  server/        context.ts, repository.ts (workspace-scoped share_link_* functions), errors.ts,
                 use-cases.ts (trip.share.manage), password.ts (argon2id), link-session.ts (HMAC
                 cookie per link), access-repository.ts (lookup, touch, attempts), throttle.ts,
                 link-access.ts (canonical ids, cached lookup, resolveLinkViewer), unlock.ts
  components/    share-links-card.tsx (Settings), share-link-dialogs.tsx, trip-preview.tsx,
                 lock-form.tsx; slice 3 adds the viewer download
  pages/         share-gate.tsx, share-trip-layout.tsx (viewer tree, today, resources), trip-preview.tsx

Trips never imports share: the Settings route composes the share card into `TripSettingsPage`, and
the share layout passes Lock to the trip's navigation through the `TripFrame`. Both trees use
`TripChrome` (header, Plan strip, phone bar) and `todayPath`. A new trip page is added to
`src/app/(trips)/trips/[tripId]/{plan,travel}` and, unless it is planner-only, to
`src/app/share/[linkId]/{plan,travel}`.
src/features/mcp/   (milestone 2)
```

`server/use-cases.ts` is the single entry point for every use-case (list, get, getDay, getToday,
create, applyChanges, setTodoStatus, previewImport/confirmImport, duplicate,
previewDateRange/confirmDateRange, delete, export). Route handlers and, later, MCP tools call only
this. UI components never contain validation, projection, data access or authorization. **Rule for
every new feature:** if a person can do it in the UI, it exists as a service use-case with a typed
input schema first, so the MCP adapter can call it without new business logic.

"Today" is computed by `resolveTripDay` from the trip's IANA time zone, never from the phone's time
zone, so it is correct before you land and identical for web and MCP. The server computes it for
redirects, MCP and the first render; in the browser `TripProvider` works it out again from the
device clock each minute (`useClientNow`, after mount so hydration matches), so it moves on at
midnight and a page saved earlier still finds today.

One view model, two layouts: views take `{ trip: TripView, layout: "plan" | "travel", can, basePath }`,
where `can(permission)` comes from the viewer's permissions. Link viewers only ever receive a
`TripView` produced by `projectTrip` (see [Access model](#access-model)).

### Database (`supabase/migrations/`)

Tables — every trip-owned table has `trip_id uuid not null references trips on delete cascade`,
`id uuid primary key`, `unique (trip_id, id)`, `version int`, timestamps:

- `workspaces(name)` and `workspace_members(workspace_id, user_id, role owner|admin)` (replaced
  `app_admins` before WP6)
- `trips` — `workspace_id`, slug, title, summary, status, window (`month`+optional `year`, or `start_date`/`end_date`,
  enforced by a CHECK), `time_zone`, `revision`, `created_by`.
- `trip_sections` — optional `date`, title, summary, sort_order, start/travel text, `pace`
  (relaxed|moderate|busy|travel_day|flexible), rhythm_note, theme_tag, overnight (`kind`
  place|in_transit|none + label), `booking_note` (admin-only), `driving_plan_id`, `accommodation_id`,
  `parking_place_id`, and `details jsonb` (optional ideas, Plan B
  `{trigger,text}`, walks `[{name,grade,distance,duration,terrain,notes,link}]`, weather
  `{forecastText,forecastDate,link}`, parking text). **No IDs live inside `details`**; every
  reference is a real column. Partial unique index `(trip_id, date) where date is not null`.
- `itinerary_items` — section_id, type (flight|drive|lodging|activity|venue|meal|note), title,
  description, state (idea|tentative|confirmed), `priority` (must|flexible|optional|booked, nullable),
  `time_label` (free text), optional structured local start/end (date, time, IANA zone), location,
  links, sort_order, `accommodation_id`, `driving_plan_id`.
- `itinerary_item_places` — (item_id, place_id, sort_order): one row for a single venue/attraction,
  several for a meal slot's candidates.
- `trip_section_weather_places` — (section_id, place_id, sort_order): a day's weather places, up to
  10 in order (checked by `trip_validate`). Replaced `trip_sections.weather_place_id` in migration
  `20261124090000`; Trip JSON v3 carries them as `weatherPlaceIds`.
- `trip_places` — name, kind (restaurant|cafe|attraction|parking|weather|lodging|airport|stop|other),
  locality, address, meal types, notes, links, and map fields, all optional in v1: `lat`, `lng`,
  `google_place_id`, `maps_url`, `coordinate_source` (`manual` | `maps_url` | `import` |
  `google_places`). **Every location in the trip is a place row**, so Milestone 3 draws markers from
  one table (see [Designing for maps now](#designing-for-maps-now)).
- `trip_accommodations` — name, area, address, check-in/out dates, status + status note, check-in/out
  windows, breakfast, kitchen, parking, facilities, free-cancellation date, links (reservation =
  admin-only; directions/pin = shareable), note.
- `trip_driving_plans` — title, origin and destination (text plus optional `origin_place_id` /
  `destination_place_id`), estimated travel text, distance text, notes, links, optional
  `route_polyline` (unused until Milestone 3); `trip_driving_stops` — plan_id, sort_order, label,
  optional flag, parking tip, optional place_id.
- `trip_accommodations` also gets an optional `place_id` (its pin), alongside the address text.
- `trip_booking_items` — section_id, name, status (booked_paid|booked|required|optional|no_booking|pending),
  detail (admin-only), link, sort_order.
- `trip_todo_categories` — title, subtitle, urgent, sort_order; `trip_todos` — optional section_id
  (null = trip-wide), optional category_id, title, details, status (open|done), due_date,
  sort_order, visibility, `completed_at`, `completed_by` (admin user id; cleared when reopened).
- `trip_notes` — optional section_id, optional item_id, kind, text, sort_order, visibility.
- `trip_resources` — title, url (https only), `kind` (`google_drive` | `link`, detected from the URL
  and used for the icon), optional description, sort_order, visibility (always `private` in v1, so
  only admins and Full trip viewers see resources; the column lets a resource be shared more widely
  later). Room to add `file` resources with storage later without changing the page.
- `trip_private_details` — category (price|personal|booking_reference|private_note), `fields jsonb`,
  and one nullable target column per target type (section, item, accommodation, booking item, place,
  driving plan) with a CHECK that at most one is set (none = trip-scoped).
- `trip_share_links` — `id` (opaque UUID used in the URL), `trip_id`, `name`, `access_level`
  (enum `share_access_level`: `full` | `highlights`), `enabled`, `password_hash`, `revision`
  (bumped on rotate, disable or access-level change), nullable `expires_at` (unused in v1, ready for
  expiring links), `created_by`, `last_used_at`, timestamps. Many per trip. Never copied by
  duplicate or import.
- `share_attempts` (throttle buckets per link + source, plus a global ceiling), `trip_operations`
  (operation key → result, for retry-safe import/duplicate).
- Reserved for later, not created in v1: `trip_members(trip_id, user_id, access_level)` for named
  viewer accounts, resolving to the same access levels.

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
| `trip_create_from_snapshot(snapshot jsonb, op_key, actor)` | Whole new trip + children atomically, with no share links; a repeated `op_key` returns the already-created trip. Used by create, **import** and **duplicate**. |
| `trip_delete(trip_id, expected_revision)` | Trip, all dependants and all its share links in one transaction (FK cascade); open link sessions fail at the next request. |
| `trip_set_todo_status(trip_id, todo_id, status, actor)` | One row: status and `completed_at/by`; bumps only the to-do's `version`, **not** the trip `revision`, so ticking during the trip never invalidates an open date-range or MCP preview. Fails if the to-do is not in that trip. Last-write-wins. |
| `share_link_lookup(link_id)` / `share_attempt_hit(…)` | Link verification: returns trip ID, access level, enabled, revision and password hash for the server only. |
| `highlights_trip_snapshot(trip_id)` | The Highlights level's only read path: allowlisted columns, `visibility = 'shareable'` filter applied in SQL, never touches `trip_private_details`. Full trip viewers use `trip_snapshot` plus `projectTrip`. |

- **Import**: Zod parse → reference/ordering/date validation → `remap-ids` → preview. Confirm sends the
  remapped snapshot + op key to `trip_create_from_snapshot`.
- **Duplicate**: `trip_snapshot` (consistent read) → same `remap-ids` routine (one old→new map per
  entity type, so three days pointing at one accommodation point at one copied accommodation; any
  unresolved reference throws) → status `draft`, title "… copy" (editable), no share links
  → `trip_create_from_snapshot` with op key. Deviation from the handoff: read and write are two
  database calls rather than one transaction; the read is still a single consistent snapshot and the
  source is never written.
- **Date range**: preview computes, from a snapshot at revision R, which days stay, which become
  undated sections (content, notes, to-dos and their links kept) and which empty days are created.
  Confirm sends that as one change set with `expected_revision = R`; a concurrent edit → 409, re-preview.
- **RLS/grants**: RLS enabled on all tables; `anon` and `authenticated` get no table grants and no
  function execute, and RLS has no policies. Every trip function takes `p_workspace_id`.

### Access-check locations

1. `src/proxy.ts` — session presence; public prefixes `/`, `/sign-in`, `/api/auth/*`, `/share/*`;
   unauthenticated `/api/*` returns **401 JSON** instead of a redirect.
2. Viewer resolution — members via `resolveMemberViewer()` (`src/features/access/server/`, over
   `requireMember` in `src/features/auth/server/context.ts`); link viewers via the link cookie (WP10):
   signature, audience `share-link`, expiry, link ID matching the URL, link enabled, link `revision`
   and access level unchanged. Then `authorize` / `authorizeMember` in every trip use-case, which
   every page loader, API route and the export route go through.
3. `routeHandler` (`src/lib/api/route-handler.ts`) — same-origin check on non-GET requests (done in
   WP1), plus `ApiError.forbidden`/`conflict`.
4. Projection — every link-viewer response is built by `projectTrip` for the viewer's permissions.
5. Database: workspace-scoped functions, composite FKs, grants, service-role-only functions, and the
   SQL-filtered Highlights read.

## Milestone 1 — v1 web app

Each WP ends with `pnpm lint`, `pnpm lint:styles`, `pnpm typecheck`, `pnpm test`, and a docs update.

### WP1 — Specs, cleanup and auth (no dependencies) — ✅ done (`840b58f`)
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

### WP2 — Theme and app shell (after WP1) — ✅ done (`MemberShell`, `ThemeMenu`, trip tokens)
- `next-themes` provider in `client-providers.tsx`; `suppressHydrationWarning` on `<html>`
  (`src/app/layout.tsx:33`); `ThemeMenu` (a dropdown: Light, Dark, Match system).
- `src/styles/tokens.css`: brand tokens already follow the TRIPS kit; align neutrals with Ink
  `#0B0C10` / Paper `#F2F4F8` and add semantic tokens for pace pills, priority chips,
  note/optional/alert boxes and the timeline spine — light and dark values, contrast-checked.
  Logo, favicons, manifest and `viewport.themeColor` are done; check the logo in dark mode once the
  provider lands.
- `(app)/layout.tsx` admin shell (logo, theme toggle, sign out). Add missing primitives via shadcn:
  dropdown menu, sheet (mobile drawers), popover. Extend `/dev/theme-playground` with the new tokens.
- **Verify**: playground in both themes; no hydration warning; no flash on reload.

### WP3 — Database schema and functions (after WP1) — ✅ done
Built as `supabase/migrations/20261124000100_create_trip_schema.sql` and
`20261124000200_create_trip_functions.sql`, tested by `supabase/tests/database/*.test.sql`
(93 tests). Notes for later packages: RLS is enabled with **no policies** and browser roles have no
grants (the service role does everything, so admin policies were unnecessary); a dated day requires
trip start/end dates and must fall inside them (checked by `trip_validate` in every write);
functions raise `TR404` / `TR409` / `TR422`, which WP5 maps to HTTP 404 / 409 / 422; the
change-set column allowlist lives in `trip_mutable_columns` and must match `trip-changes.ts`.

- Migrations for all tables, constraints, indexes, RLS, grants and functions above; `pnpm db:types`.
- `supabase/tests/*.sql` (pgTAP via `supabase test db`): cross-trip reference rejected for every
  relationship; one dated section per date; window CHECK; cascade on delete; anon / authenticated
  non-admin / authenticated admin cannot read or execute anything directly; the Highlights snapshot
  never returns private columns or private rows; share links of one trip cannot point at another; `trip_set_todo_status` rejects a to-do from another trip,
  sets and clears `completed_at/by`, and leaves the trip `revision` unchanged.
- Scripts: `test:db`; schema drift = `pnpm db:types && git diff --exit-code src/types/database.ts`.
- **Verify** against the local stack only (`SUPABASE_TARGET=local`).

### WP4 — Trip JSON contract and pure domain (after WP3; parallel with WP2) — ✅ done
Built in `src/features/trips/schema/` (Zod v1 schema, limits; JSON Schema at
`schemas/trip.v1.schema.json`, kept in sync by a file-snapshot test) and
`src/features/trips/domain/`, with synthetic fixtures in `src/features/trips/fixtures/`. Notes for
later packages: parse/validation issues carry only `{ code, path }` (never values), and the import UI
maps codes to copy in `messages/`; day `details` are stored as the camelCase JSON object from the
document; `completed_by` is account data, so it is never exported and is sent as null on import;
`planDateRangeChange` orders days as dated by date, then already-undated sections, then newly
undated days; "today" uses the trip's zone via `resolveTripDay`. The low-level
`TripChangeOperation` type matches `trip_apply_changes`; WP5's typed change schema builds on it.

- `schema/trip-document.ts`: strict Zod v1 (`schemaVersion: 1`, unknown versions reported explicitly)
  covering every entity above, incl. `sensitive`, `resources` and the optional map fields on places
  (see [Designing for maps now](#designing-for-maps-now)), so Milestone 3 needs no schema version
  bump. `pnpm schema:generate` writes
  `schemas/trip.v1.schema.json`; a test fails on drift.
- `domain/`: reference and ordering validation with path-specific errors that never echo values,
  real-date/range/IANA-zone/currency checks, ambiguous or nonexistent local time detection, size cap
  before parsing, viewer-download detection (`format: "trip-share"` at any access level → "please
  supply canonical Trip JSON"), `remap-ids`, document ⇄ snapshot mapping, date-range planner,
  `maps-url.ts` (extract coordinates or a place ID from a pasted Google Maps link when present; never
  fetches), and `current-day.ts`
  (`resolveTripDay`: the trip's local date from its IANA zone, mapped to the dated section for that
  date; `before` / `after` / `undated` otherwise; a gap day inside the window resolves to the
  nearest earlier day).
- Synthetic fixtures in `src/features/trips/fixtures/` (rich trip with shared accommodation across
  three days, meal slot with three venues, private details on several targets; plus invalid variants).
- **Verify**: unit tests incl. document → snapshot → document equality and remap completeness
  (no old ID survives; shared references stay shared); `resolveTripDay` across midnight in the trip
  zone while the device is in another zone (e.g. 23:30 Bucharest vs 10:30 next day Auckland), first
  and last day, before/after the trip, month-only windows and DST changes.

### WP5 — Access model, trip service and admin API (after WP3, WP4) — ✅ done
Built as `src/features/access/` (permissions, Viewer, `authorize`), `src/features/trips/server/`
(use-cases, workspace-scoped repository, route context, errors, persistence mapping),
`src/features/trips/api/` (browser `service.ts` / `queries.ts` / `mutations.ts`),
`schema/trip-changes.ts`, `schema/requests.ts` and routes under `src/app/(trips)/` (layout as
reorganised by the foundation review below). Notes for later packages: trip errors are
transport-neutral (`TripError`, `AccessDeniedError`) and `toApiError` (passed as `mapError` to
`routeHandler`) maps them to 404 / 403 / 409 / 422 with only codes and identifiers in `details`.
Conflicts carry a code: `stale` (trip revision), `stale_version` (one record), `duplicate_id` or
`operation_key_reused`. Every create-like request carries a client-generated `operationKey`;
`GET /api/trips/[tripId]` returns a `TripReadModel` (members also get `revision` and record
`versions`); `useSetTodoStatus` updates the cached trip optimistically so every surface shows the
tick, rolls back only that task on failure and stores the returned version. `pnpm test:int` runs
the integration tests against the local stack.

**Foundation review before WP6 (done).** Workspaces added as the tenant boundary (see Decisions).
Code reorganised: `features/access` is generic (no trip imports); the projection moved to
`trips/domain/project-trip.ts` and reports `content: "complete" | "shareable"` instead of a level
name; server-only trip code moved to `trips/server/` (`use-cases.ts`, `repository.ts`, `context.ts`,
`errors.ts`, `persistence/`), `trips/api/` is browser only, and ESLint enforces these boundaries.
The change-set contract no longer names database columns (`server/persistence/change-columns.ts`
does); operations are insert/update/delete, never upsert, so a stale edit cannot resurrect a deleted
record. Every change set and date-range change is applied to the trip in memory and validated as
Trip JSON before it is written. Route handlers read typed `params` (`uuidParam`) and map trip errors
through `routeHandler`'s `mapError` (replacing `runTripAction` and position-based `validatePathUuid`).
Highlights no longer receives resources. The `db:*` scripts default to the local stack and
`db:migrate` needs `--yes-remote` for the hosted one.

**Second review (done).** Fixed: the Highlights read omitted `visibility`, so shareable notes and
to-dos never reached Highlights viewers (migration `20261123220000`, which also scopes that read
to the workspace and stops a repeated tick from bumping a to-do's version); the in-memory check
now also enforces the database's row constraints (unique sort orders, coordinate pairs, end date
needs a start date, JSON sizes), so imports and edits fail before writing; conflicts are told
apart; creates always carry `sortOrder`; every link-viewer response goes through `projectTrip`;
duplicating needs `trip.viewPrivate` + `trip.create` instead of `trip.edit`. Server-only code of
`auth` and `account` moved to their `server/` folders and the ESLint boundary covers every
feature. Starter leftovers were removed (unused HTTP-client features, shared types, storage
helpers), the manifest is generated from `brand`, touch targets reach 44px on touch screens, and
`AdminShell` is now `MemberShell`.

- `src/features/access/`: `Viewer`, the permission vocabulary, the role and access-level registry
  (`full`, `highlights`), `authorize(viewer, permission, tripId)`, `authorizeMember`, and
  `resolveMemberViewer` (link viewers are added in WP10). `projectTrip` with per-tier allowlists and
  the `SharedTripView` type live in `trips/domain/`. Every use-case takes a `Viewer` and authorises
  it first.
- `server/repository.ts`, `server/context.ts`, `server/use-cases.ts`, route handlers under
  `(trips)/api/trips/**`, export route, browser `service.ts`/`queries.ts`/`mutations.ts`, and
  `uuidParam` (`src/lib/api/validate.ts`) for route params.
- `schema/trip-changes.ts`: discriminated union of typed changes with a per-entity mutable-field
  allowlist (reused verbatim by MCP), including `todo.setStatus`.
- `setTodoStatus` use-case and `PUT /api/trips/[tripId]/todos/[todoId]/status` (body `{ status }`,
  members only, same-origin, rate-limited); `getDay` and `getToday` use-cases on top of
  `resolveTripDay`. Browser mutation `useSetTodoStatus` with optimistic update and rollback, shared
  by both layouts, the day view and Trip To-dos. The route checks `todo.setStatus`, never the mode.
- **Verify**: integration tests (`*.int.test.ts`, `pnpm test:int`, local stack): two trips edited
  independently; import atomic rollback on a mid-way failure; confirm retry returns the same trip;
  duplicate isolation (edit copy's accommodation, change a to-do, delete a copied entity → original
  byte-identical); stale revision → 409; export → import → export round trip equal modulo IDs;
  non-admin and signed-out get 403/401 on every route; a to-do status change with a to-do ID from
  another trip is rejected, and a tick does not make an open date-range preview stale.
- Unit tests for the access model: the permission table per access level; `projectTrip` with
  `full` keeps every private field and drops only admin-operational data; with `highlights` it
  keeps only allowlisted shareable fields (fixture sentinel values for prices, references, personal
  details, private notes and reservation links must be absent); a link viewer is denied any other
  trip.

### WP6 — Trip list, create, import, duplicate (after WP2, WP5) — ✅ done
Built as `src/features/trips/components/list/` (`TripListView`, `TripCard`, the New trip, Import
and Duplicate dialogs) and `domain/trip-list.ts` (`tripPhase`, `groupTrips`). Notes for later
packages: the list is read from React Query only; `TripListPage` prefetches it on the server behind
a skeleton, or leaves it to the browser, per `appConfig.dataLoading.tripList` (see Data loading in
`docs/agent-rules/project-architecture.md`); each item carries a `phase` (`now` / `upcoming` / `later` / `past`, computed in the
trip's time zone, archived counts as past) and, while in progress, `today` (day number and planned
day) for the "Today" shortcut. Cards, dialogs and the shortcut link to `routes.tripPlan`,
`routes.tripTravelDay` and `routes.tripTravel`, which WP7 builds (until then they show Not found).
Every dialog generates its operation key once per opening, so a double submit creates one trip.
Cards are full width. Card menu: Duplicate, "Download trip file", Share (disabled, "Soon", until
WP10) and Delete trip, which asks for the trip name and sends the listed revision (a changed trip
answers 409 and the list refreshes); WP9 adds the same delete to trip settings. List actions read
Import, then New trip (the main action last). Dates are formatted by `useCalendarDates`, never by
`Intl` range formatting, whose spacing differs between server and browser ICU builds and broke
hydration. Trip JSON versions are upgraded on import (see `docs/product/02-TRIP-JSON.md`,
Versioning; v3: up to 10 ordered weather places per day, `weatherPlaceIds`). Trips also carry
`countries` (ISO alpha-2 codes, visiting order; Trip JSON v2, migration `20261123230000`), picked in New trip with `CountryPicker` and listed on the card next to
a trip icon (`TripIcon`, `plane` for now; `TRIP_ICONS` is the set a future per-trip icon picks from).
Country names are app copy in `messages/en/countries.json`, never `Intl.DisplayNames`, whose data
differs between server and browser. New trip asks for
a name, optional first and last day, and the destination's time zone; a month-only window is
not offered there (it stays in Trip JSON and comes back with trip settings in WP8). `Button` with `href`
now renders a real link, `TimeZonePicker` and `CountryPicker` (searchable Base UI comboboxes) serve long pickers, and inputs use 16px text
on phones.

- `/` trip list (title, dates or window; the trip status is stored but hidden in the UI until trip settings can change it), blank-trip dialog, import dialog (file →
  preview with title, dates, counts, errors/notices → confirm), duplicate dialog with editable
  "… copy" title; all open the new trip in Plan mode. Loading, empty, error/retry states. Copy in
  `messages/en/trips.json` (register in `src/i18n/messages.ts` and `next.config.ts`).
- Mobile: the list is a single column of large tappable cards; a trip in progress is pinned on top
  with a "Today: Day N · <title>" shortcut straight into Travel mode; create/import/duplicate open as
  bottom sheets on phones; importing accepts a file from the phone's Files app.
- **Verify**: RTL tests for dialogs and states; double-submit creates one trip; manual check at
  375px in both themes.

### WP7 — Trip views and both layouts (after WP5; parallel with WP6)
Delivered in four slices, reviewed and committed one by one. **Slice 1 (done):** routes
`/trips/<id>/plan` and `/travel` share `TripLayout` (membership, trip id check, prefetch per
`appConfig.dataLoading.trip`, 404 for a trip the member cannot see) and the client `TripShell`
(loading, missing and failed states once; sticky sidebar on desktop with guides then days; pages
read `useTripContext`). Phones get `TripBottomBar` (Summary, Days and Guides sheets, To-dos; room
for Map). `ModeSwitch` keeps the page. Day colours `--day-1` … `--day-10` (white text >= 4.9:1,
same in both themes) and `describeTripDays` (number, colour, overnight, new stay, today) feed the
Summary, the day list and later the map. **Slice 2 (done):** `…/days/<sectionId>` in both layouts
renders `DayView` from `describeDayDetail` (references resolved within the trip, works on the
shareable view), modelled on the NZ guide's day card (decided in the slice 2 review): a sticky
day bar (day disc back to the top, quick links to every section present with the one being read
marked, previous/next day), an intro card (day number and date, theme, title, description,
Start/Travel/Pace strip, rhythm note, overnight and driving-plan chips), then the sections below,
empty ones left out. Every section is a card that folds: Plan opens all; Travel opens the Timeline,
Getting around (with the drive's "Open in Google Maps") and To-dos; a quick link or a `#<section>` link opens its section. On trip pages other than the
summary the shell's back link names the trip and returns to its summary; the summary keeps
"All trips". `TodoList` (shared with Trip To-dos) ticks with `useSetTodoStatus` for viewers who
hold `todo.setStatus` (`canTickTodos`: members in v1), rolls back with a retry toast on failure,
and shows a read-only mark otherwise. **Slice 3 (done):** guide pages under both layouts
(`components/views/guides/`): Itinerary (every day folding, open in Plan, today in Travel),
Hotels (`#hotel-<id>` cards with nights and the days there; a day's hotel chip and Hotel
section link to them), Driving (rental cars with pick-up and drop-off, then drives grouped by
the rental in use, folding to numbered stops, parking tips, "Copy stops" and Google Maps
directions; `#drive-<id>` opens one), Restaurants & cafés (by day and meal slot, then other
places; a meal option on a day's timeline links to its row, `#meal-<itemId>-<placeId>`, which
opens highlighted), Trip To-dos (by category, urgent marked, each linking to `…/days/<id>#todos`) and
Resources. Trip JSON v4 adds `rentsCar` (asked in New trip; settings toggle in WP8) and
`carRentals`; a trip without a rental car hides the Driving guide, drives, parking and car
events. Each rental's pick-up and drop-off appears on its day's timeline, placed by time
(`timelineRows`). Timeline items may carry a `googlePlaceId` for exact Maps links. **Slice 4
(done):** opening Travel goes through `/travel/today` (`routes.tripTravel`), which redirects
to today's day while the trip is in progress (trip time zone) and to the Summary otherwise.
In Travel during the trip the phone bar's first tab is **Today** (Summary moves into the
Guides sheet); outside the trip the Days sheet says why there is no today. A day's Timeline
has a "Highlight must-sees" switch (remembered per browser) that fades (pale and without colour, back in full under the pointer or focus) flexible and optional
entries.

**Now / Next (done, on the road slice 2):** on today's day in Travel (members and share-link
viewers), the timeline marks the entry under way ("Now", ringed dot, `aria-current="time"`) and the
next one to start ("Next"), with a **Jump to now** / **Jump to next** button that scrolls the entry
into view and focuses it (no smooth scroll with reduced motion). The page still opens at the top,
where a **Now and next** card (on the road slice 4) leads the day.
`domain/now-next.ts` (`nowAndNext`) ends an entry at the second time in its label, else its end
time, else the next timed entry's start; untimed entries are skipped; an entry with its own zone (a
flight) is read on that zone's clock. It updates every minute, only after mount. The phone bar's
Today tab links straight to today's day; `/travel/today` stays for links from outside.

- **Plan and Travel are layouts, not permissions.** The same view components render both; the
  layout changes arrangement and density, the viewer's `can()` decides which controls appear. A mode
  switch in the header keeps the current page (in Travel below `lg` the header hides it and the
  More sheet's "Switch to Plan" does the same). This WP builds both layouts read-only plus to-do
  ticks; WP8 adds the Plan-only edit controls.
- Shared components in `components/views/` for Summary (day rows with route, stay-change marker),
  Itinerary, Accommodations (collapsible cards folded to name, dates, nights and area; in Travel
  tonight's hotel is marked and open; `#hotel-<id>` opens the card), Driving guide (collapsible cards, numbered stops, parking tips, copy
  stops, map links, `#drive-<id>` opens the card), Restaurants and cafés (grouped by day + meal slot,
  then unlinked places), Trip To-dos (categories, scope label, link to `…/days/<id>#todos`),
  Resources (title, icon by kind, opens in a new tab; page and navigation entry only for viewers
  who can see private-tier content).
- Map-ready presentation (see [Designing for maps now](#designing-for-maps-now)): day colour tokens
  `--day-1` … `--day-10` in `tokens.css` (light and dark) used for day badges, the day list and
  timeline accents; one icon per place kind in lists and cards; layout components built as a list
  column that can later sit beside a map panel.
- Day detail (order changed in the slice 2 review so the timeline leads): Intro (date, theme tag,
  title, summary, Start/Travel/Pace, rhythm note, overnight chip) → Timeline (time badge, priority
  chip, "Open in Google Maps", links, meal slot options) → Hotel (dedicated section, labelled "Hotels" as a guide: status, check-in and
  out windows, address with Maps, breakfast, kitchen, parking, facilities) → Getting around (drive
  row linking the driving guide, parking row) → Bookings → To-dos → Notes & tips → Optional ideas
  → Plan B → Walks & trails → Weather. Empty optional sections hidden.
- **Travel shell, designed for the phone first:**
  - Opening Travel mode while the trip is in progress lands on **today's day** (`getToday`,
    trip time zone); otherwise on the Summary. Today is highlighted in the day list and Summary.
  - A floating frosted-glass bottom bar within thumb reach, five tabs at most (decided in WP7
    polish): **Summary**, **Days** (a sheet listing every day with date, title and overnight
    town), **Guides** (a sheet: Itinerary, Hotels, Driving, Restaurants & cafés; pages the bar
    already reaches by a tab or More are left out), **To-dos** and **More** (a sheet: Resources,
    Settings in Plan, the other layout, Save for offline, the trip download in Plan). **Today** (slice 4; hidden outside
    the trip, with a short reason in the day list) and the Milestone 3 **Map** tab must each
    replace a tab rather than add a sixth; which one is decided when they are built.
  - A quiet header below `lg` (slice 4): it scrolls away with the page instead of sticking, and
    leaves out the Plan/Travel switch.
  - A sticky day bar with section quick links and previous/next day buttons, pinned at the very
    top on phones (under the header from `lg`); swipe between days as an enhancement only.
  - The must-see highlight toggle (per-browser preference).
  - On desktop the same content uses side rails instead of the bottom bar.
- **Plan layout (read side):** the denser, overview-first arrangement used for planning: whole
  itinerary with all days expanded, guide pages, Trip To-dos with categories and due dates. Viewers
  with share links see it read-only.
- **To-do ticks in both layouts:** whoever holds `todo.setStatus` (admins in v1) ticks and unticks
  to-dos in Plan and in Travel (full-row tap target, optimistic update via `useSetTodoStatus`).
  Viewers without it see the status as a read-only mark. Adding, editing, moving and deleting are
  Plan-layout edit controls (WP8).
- The day view on a phone puts what you need in the moment first: the intro, then the timeline
  open; every other section folds to one line with a hint (stay name, travel time, counts) and
  opens from the day bar's quick links.
- Local development seeds a git-ignored `src/features/trips/server/dev-trip.local.json` (a real
  trip with prices, booking references and personal details removed) when present, else the
  synthetic fixture; `/api/dev/sign-in?reseed=1` replaces the dev workspace's trips.
- **Verify**: RTL per section incl. empty states; view built from the rich fixture; landing on today
  vs Summary with a mocked clock; to-do tick in either layout updates both the day view and Trip
  To-dos and rolls back on failure; Travel renders no edit controls apart from to-do checkboxes; a
  viewer without `todo.setStatus` gets no checkbox in either layout; the mode switch keeps the page;
  manual check at 375px in both themes.

### WP8 — Plan-mode editor (after WP6, WP7) — ✅ done
Delivered in four slices (day-first). **Slice 1 (done):** the editing foundation in
`components/edit/`: edit controls only in Plan for viewers who may edit (`useCanEdit`); one
`EditSheet` per record (side sheet on desktop, full-height bottom sheet on phones, explicit
Save, discard confirmation, conflict message beside Save); drafts kept in session storage
(`useEditDraft`) so input survives locking or a reload; `useSaveTripChanges` sends single-record
changes with the record's version (`expectedRevision` only for multi-record edits);
`RecordSheet` wraps it with places created inline (`PlaceSelectField`, `PlaceListField`, a Maps
link keeps its coordinates). Feature forms keep the `useState` + `FormField` pattern (not the
react-hook-form kit). Built on it: Trip settings (`plan/settings`: name, summary, countries,
time zone, "We're renting a car"; dates read-only until WP9), the day overview, tonight's hotel
or overnight ("Where you sleep", from the Hotel pencil), and per-section
sheets for getting around, optional ideas, Plan B, walks and weather (up to 10 places); an
"Add to this day" menu for missing sections; add undated days, and delete one from its Edit
day sheet. **Slice 2 (done):**
timeline entries in Plan: an `ItemSheet` (time first, so changing a time is two taps; title,
kind, priority, details, places or a meal slot's options, location, Google place id, links,
optional exact start/end times and zone, hotel and drive links, and a Day select that moves the
entry to the end of another day); Earlier/Later/Edit on each entry and "Add entry" (also in
the day's Add menu); delete with confirmation. Builders live in `domain/edit/item-changes.ts`.
Adds, moves and reorders renumber the affected day in the same change set at the trip's
revision, because deletes leave gaps in stored order; plain field edits check the entry's
version. **Slice 3 (done):** guide records in Plan, each in a `RecordSheet` with Delete behind
a confirmation (`DeleteRecordDialog`). Hotels page: "Add hotel" and Edit on each card, every
field including the private booking ones, and "Make it the hotel for these nights" for the
stay's nights that use another hotel or none (a new stay starts where the last one ends).
Driving page (when the trip rents a car): "Add rental car" and "Add drive"; Edit on each rental
card and drive. A rental has pick-up and drop-off (date, time, where, place), checked like the
database (never back before pick-up). A drive has its route, a stops list (label, optional,
parking tip, place; add, reorder, remove) and, when new, the day it's driven. Adding, removing
or reordering stops renumbers every stop at the trip's revision. Restaurants page: "Add place"
and Edit on each place; Plan editors also get an "Other places in this trip" group so sights,
parking and weather spots can be edited too. A new Maps link pins the place (coordinates, and
the Google place id when none is given). Builders live in `domain/edit/guide-changes.ts` on
the shared `recordChange` (`record-changes.ts`). Deleting a record clears references to it
(database `on delete set null`); a deleted place leaves meal options and day weather.
**Slice 4 (done):** the planning records, builders in `domain/edit/planning-changes.ts` and
`private-details.ts`, sheets in `components/edit/planning-sheets.tsx`. On a day (Plan editors):
the Add menu adds a to-do, note or booking; bookings, to-dos and notes get an edit button each
and an Add button in their section; Bookings has an "Add booking note" button for the day's private
booking note;
a note on a timeline entry is edited from the entry, and a day note can be moved under an entry
("About"). Trip To-dos adds to-dos (from a category, into it) and categories, edits both, and
moves categories up and down; planners also see empty categories. A to-do is one record on
both surfaces. Resources: add and edit (https only; a Google Drive link picks the Drive kind).
The Summary gains a Planning notes card (shareable notes for share-link viewers; add and edit
in Plan) with the trip-wide private details. Private details (decided in the slice 4 review):
`RecordSheet` takes a `privateTarget` and adds a "Private details" list (booking reference,
price, personal detail, private note) to the sheets of days, entries, bookings, hotels,
rentals, drives and places, saved in the same change set; a read-only "Private" block shows
them on those cards in both layouts to viewers whose trip carries them (members and Full trip
viewers). Adding bookings, categories or resources renumbers that list at the trip's revision,
since their order is unique in the database. **Review follow-ups (done):** a code and spec
review after slice 4. Fixes: drafts keep the values the sheet opened with and saves are rebased
onto the latest record (`domain/edit/rebase.ts`), so a save after a conflict, or from a restored
draft, sends only that person's edits; a record deleted elsewhere shows "deleted elsewhere" and
its draft is dropped; failed deletes and day adds toast (a conflict says so); end dates need a
start date; walk links are checked; unused inline places aren't created; flights across zones
get two zone pickers; trip settings save at the trip's revision. Trip-wide private details moved
to their own Summary card, the Plan strip above the site header, the bottom bar now shows below
`lg` (tablets had no trip navigation), Download is in the desktop sidebar, "Add an undated day"
is in the phone's Days sheet, and resources lost their visibility switch (private in v1). The
editing decisions (who edits, drafts and conflicts, ordering, delete semantics, private details,
planning notes, places, navigation) and what v1 leaves uneditable are recorded in
[DECISIONS.md](product/DECISIONS.md). The bullets below are the original WP8 brief; where they
differ (the `Form` kit, reorder and move for every list, a visibility switch on resources) the
slice notes and DECISIONS win. **Export and import (done, after WP8):** the desktop sidebar's
Download link moved to an "Export and import" card on Settings, which can also import a Trip
JSON file into the trip, replacing everything in it after a warning and an explicit
confirmation (DECISIONS: "Export and import"). The database gains `trip_replace_from_snapshot`
(migration `20261124100000_add_trip_replace.sql`, pgTAP `04_replace.test.sql`): it locks the
trip at the confirmed revision, empties every child table, takes the trip's fields from the
file, inserts its records (remapped to fresh ids in the service) and validates, in one
transaction. Route `POST /api/trips/<id>/import`; use-case `importIntoTrip` needs `trip.edit`
and `trip.delete`.
- The Plan layout gains edit affordances, rendered only when the viewer holds `trip.edit` (admins);
  link viewers in the Plan layout never see them, and every write is re-authorized on the server: forms via the existing `Form`
  (`src/components/ui/form/form.tsx:93`) for trip settings, sections, items (incl. linking
  places/accommodation/driving plan, meal-slot candidates), places, accommodations, driving plans +
  stops, booking items, notes, to-dos + categories, resources (title + https URL), private details.
  Every location field (stay, stop, parking, venue, weather town) picks or creates a place; place
  forms take an optional Google Maps link and keep any coordinates it contains;
  visibility switch (default
  private); move up/down and move-to-day; delete with `ConfirmationDialog`
  (`src/components/common/confirmation-dialog.tsx:24`).
- **To-dos, one record two surfaces**: Trip To-dos and the day view both read `tripQueries.detail`
  and both mutate through the same `updateTodo`/`createTodo`/`deleteTodo` change on `trip_todos`;
  the React Query cache is updated once, so both reflect it. Trip To-dos can create trip-wide or
  day-assigned tasks.
- Mode switch Plan ⇄ Travel, full export button in both modes.
- Mobile: each record edits in a full-height bottom sheet with a sticky Save bar above the keyboard;
  "add a note / add a to-do / change a time" are reachable in two taps from the day view; unsaved
  input survives the screen locking or the app going to the background.
- **Verify**: RTL for forms; integration test that a to-do edited from either surface is the same row;
  quick edits completed on a 375px viewport.

### WP9 — Destructive flows (after WP8) — ✅ done
Delivered in Settings (Plan editors). **Change dates** (`components/edit/change-dates-dialog.tsx`):
pick new exact dates or remove them (no "month" option from Settings), then a preview from
`POST /date-range/preview` lists the days that keep their date, the days that become undated
(with their old date and title) and the new empty days; nothing changes until "Change dates"
confirms at the preview's revision. A 409 rebuilds the preview and says someone else changed the
trip, so the person confirms again against the latest version. The date rules are shared with
New trip (`validateTripDates`). **Delete trip**: a last "Delete trip" card reuses the trip
list's type-the-name dialog (`DeleteTripDialog`, now taking `onDeleted`) and then opens My trips.
- Settings page: **date-range change** (preview dialog with old/new window, days kept, days becoming
  undated, days created → second confirmation; stale revision message) and **delete trip** (second
  confirmation requiring the trip title, stating that its data and all share links are removed).
- **Verify**: cancel leaves data untouched; out-of-range days keep content, notes, to-dos and task
  status; concurrent change invalidates the confirmation; the deleted trip's admin URLs and every
  one of its share links stop working immediately.

### WP10 — Share links and viewer access (done)
**Slice 1 (done): Share links in Settings and Preview as viewer.** Migration
`20261124120000_share_link_functions.sql` adds workspace-scoped `share_links_list` (never the hash),
`share_link_create` (live at once; a password is required; at most 20 per trip),
`share_link_update` (bumps `revision` when the level, on/off or password changes; a rename keeps
it), `share_link_delete` and `share_link_touch` (last opened, set on unlock in slice 2), service role
only (a later migration, `20261125090000`, locks the trip while creating, so the limit holds under
concurrent creates). Passwords are hashed with argon2id (`@node-rs/argon2`). Routes:
`/api/trips/<id>/share-links` (GET, POST), `…/share-links/<linkId>` (PATCH, DELETE) and
`…/<linkId>/password` (POST). Settings → Share links lists each link (name, level, on/off switch,
last opened, Copy link, ⋯ Change level / New password / Delete with confirmations); New link suggests
a readable passphrase (editable) and shows the link and password once. Preview as Full trip /
Highlights first showed only the Summary inside the planner's frame; since 2026-11-27 it is a full preview
(see "Preview as viewer" below).
**Slice 2 (done): the gate, viewer session and viewer pages.** `/share/<linkId>` asks for the password
of an open link and shows one identical "unavailable" page for anything else (unknown, off, expired,
deleted, malformed), with generic metadata. Link ids have one spelling (lower case): any other is
redirected, and every key and cookie path uses it. `POST /share/<linkId>/unlock` (a plain form post,
same-origin only) first counts the HMAC-hashed source site-wide (30 / h), then looks the link up: one
that isn't open fails like a wrong password without hashing (the gate already shows which links are
open). For an open link it counts per link + source (10 / 15 min), per link (60 / h) and site-wide
(2000 / h), stopping at the first full bucket, verifies with argon2id, sets the
`trips_share` cookie (HMAC-SHA256 with a key derived from `SHARE_LINK_SECRET`; claims link, trip,
level, revision, expiry; `HttpOnly; Secure; SameSite=Lax; Path=/share/<linkId>; Max-Age=7d`),
records last opened and opens `travel/today`. `POST …/lock` (same-origin only) clears it; a copied
cookie stays valid until it expires or the link's revision changes. `resolveLinkViewer` accepts a
session only while the link is on, unexpired and at the session's revision and level.
`/share/<linkId>/{plan,travel}/…` re-export the member pages (no Settings or Preview);
`ShareTripLayout` loads the trip on the server through the viewer projection and passes it in a
`TripFrame` (base path + model), so `TripShell`, the phone bar and the Plan strip never fetch or
cache it, and every link stays under `/share/<linkId>` (`useTripPage` builds from the frame's
base). Viewers get no "All trips", account menu, Settings, member export, edit controls or to-do
ticking; Lock sits in the header and the More sheet; a Highlights `resources` URL is a 404.
`next.config.ts` sets `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store` on
`/share/:path*` (Next sends its own stricter no-store for dynamic pages). The preview stays a
Summary-only view for now.
**Slice 3 (done): viewer download and leak tests.** `GET /share/<linkId>/download` (the link's
session, else the gate) returns `exportForViewer`: the trip from `getTrip` for that viewer, so a
Highlights file is the Highlights projection, in `{ format: "trip-share", schemaVersion, trip }`.
The envelope does **not** record the access level (viewers never see a level name; DECISIONS), and
import refuses it. Viewers find Download beside Lock in the header and the More sheet.
`share.int.test.ts` creates real links on the rich fixture trip, unlocks them through the real
handler with real argon2 hashes and downloads through the real route: no `SENTINEL-*` value, hash or
link name in a Highlights file, every sentinel in a Full trip one; a session never opens another
link; a new password, switching off or changing the level ends open sessions, independently for
two links on one trip. Checking rendered HTML and RSC payloads for sentinels needs a running build
and moves to WP11's Playwright suite.
- **Settings → Share links** (admins, `trip.share.manage`): list the trip's links with name, access
  level, enabled state and last used; create a link (name, access level `Full trip` or `Highlights`,
  password), copy its URL, rotate its password, change its access level, disable or delete it. The
  form states plainly what each level reveals ("Full trip shows everything, including prices and
  booking references"). Rotating, disabling or changing the level bumps the link `revision` and ends
  its open sessions.
- **Preview as viewer**: `/trips/[tripId]/preview/[accessLevel]/travel/…` is every page a share link at that
  level serves (Summary, days, Itinerary, Map, Hotels, Driving, Restaurants, To-dos, and Budget and Resources
  for Full trip), in the Travel layout as viewers open it. `TripPreviewLayout` reads the trip as a synthetic link
  viewer and hands it to the shell in a `TripFrame`, exactly as `ShareTripLayout` does, so every link stays inside
  the preview and a Highlights preview's pages hold nothing private. A strip above the header says what the
  preview is, and a marker that stays on screen ("Preview: Highlights · Exit preview") leads back to Settings.
  Planners only (`trip.share.manage`); maps use the planner's own counted map access.
- `/share/[linkId]`: generic gate (generic title and metadata; one identical "unavailable" page for
  unknown, disabled, expired and deleted links), `unlock` (bounded input, argon2id verify, throttle
  by link + source with a global ceiling, stored in `share_attempts`; source = Vercel's forwarded
  client IP), cookie `Secure; HttpOnly; SameSite=Lax; Path=/share/<linkId>; Max-Age=7d`, signed with
  `SHARE_LINK_SECRET`, audience `share-link`, carrying link ID, trip ID, access level and link
  revision. `lock` clears it. `resolveViewer` turns a valid cookie into a link `Viewer`.
- **Viewer route tree**: `/share/[linkId]/travel/…` and `/share/[linkId]/plan/…` render the same
  page components as admins, read-only, with a mode switch; the Travel root opens on today's day
  while the trip is in progress. No to-do checkboxes, edit controls, share settings, export or delete
  appear for any v1 access level, and the matching API routes refuse link viewers.
- Viewer pages are server-rendered (no trip data in client caches or browser storage). A **viewer
  download** is generated from the same projection, envelope `format: "trip-share"` with the access
  level recorded; the Full trip download therefore contains private data, the Highlights one does not.
- Headers on every `/share/*` response incl. the gate: `X-Robots-Tag: noindex, nofollow`,
  `Cache-Control: private, no-store` (set in `next.config.ts` `headers()` and in handlers).
- **Verify**: unit tests for cookie tamper, expiry, wrong link, cross-trip, stale revision and
  changed access level, and throttling; integration: with a Highlights link the fixture sentinel
  values (prices, references, personal details, private notes, reservation links) appear in no HTML,
  RSC payload, metadata or download, while with a Full trip link they all appear; neither level ever
  receives share-link data or another trip; downloads equal the projection; two links on one trip
  are rotated and disabled independently; the Resources page, its navigation entry and the Drive URL
  are present for Full trip and absent for Highlights (a direct request to the Highlights
  resources URL returns the same not-found page as any unknown page); Highlights pages contain no
  access-level name, "hidden"/"private" wording, empty sections or counts that include hidden items.

### Trip snapshots (done, between WP10 and WP11)
Saved versions of a trip to go back to, on demand rather than a full history. Members save one from
**Settings → Snapshots** (optional name; at most 20 per trip, kept until deleted), and one is saved
automatically before importing a file over the trip, changing its dates and restoring (the newest
10 automatic ones are kept, plus the one being restored; `before_mcp` is reserved for MCP edits).
An automatic snapshot is saved only once the change passed every check, so refused changes leave
none. A snapshot stores the trip's Trip JSON document with its schema version (`trip_snapshots`,
migrations `20261125200000` and `20261125204500`), so old snapshots restore through the document
upgrade steps. Restore shows the snapshot next to the trip as it is now, then replaces everything at
the compared revision with record ids kept (day URLs keep working) and to-do ticks as they are now
(matched by id, or by title after an import gave new ids); the trip as it was is saved first, so a
restore can be undone. Snapshots keep private details deleted from the trip later; Settings says
so, and deleting the snapshot removes them. Listing, saving and deleting need `trip.edit` and `trip.viewPrivate`; restoring also needs
`trip.delete`. Verified by `06_snapshots.test.sql`, the use-case and card tests and a restore round
trip in `trips.int.test.ts`.

### On the road (done, before WP11)
Four slices from the UI/UX review, for using the app during the trip. **Slice 1 (done): To-dos.**
Trip To-dos opens with "N of M to-dos done" and a progress bar, a "Hide done" switch remembered on
this device (`useStoredFlag`, LocalStorage `todosHideDone`), and a "Due soon" card listing open tasks
overdue or due within 7 days of today on the trip's clock (`domain/todo-progress.ts`). An open
task whose due date has passed reads "Overdue · was due …" wherever it's listed. Viewers get the
same read-only. **Slice 2 (done): Now / Next on today's timeline** and today worked out in the
browser (described under WP7).
**Slice 3 (done): offline reading** for members. A hand-written service worker (`public/sw.js`, no
dependency, registered per build as `/sw.js?v=<build id>` in production from the member trip shell)
fetches the trip list (`/`) and Travel pages network-first: the page streams to the browser as
usual and a copy is kept in the background (once someone has stayed on the page for 3 seconds, and not with Data
Saver on or on a 2G-class connection); with no connection, or none within 4 seconds, it serves the kept copy, or
`/offline` (a static public page) for a page never kept. A page is kept only if it carries the
member's account marker (`OfflineMarker`, rendered once the trip or list has loaded, with a hashed
account tag), so failed loads, error screens and skeletons are never kept, and one account's pages
are kept at a time (another account's page deletes them). Sign-in, no-access and the signed-out
home carry a `clear` marker that deletes every kept page, so a session that ends any way (expiry,
removal, a failed sign-out) leaves nothing readable; sign-out also clears them on any attempt.
Build files and icons are cache-first per build; the current and previous builds' files are kept.
**Save for offline** (More on phones, the desktop sidebar) keeps the trip list and every Travel
page of the trip at once, with progress, always finishing (a worker that goes quiet ends the save
with what was kept), and remembers when on this device. Offline, a banner says the trip is a saved
copy and ticks and edit controls are off, so no change fails half-way. Plan pages, share links,
the API, downloads and previews are never kept; a page that answers 404 is dropped.
Changes made offline are not queued; that stays a later phase. Verified by the worker's rule and
behaviour tests (`src/lib/offline-worker*.test.ts`); the in-app browser can't run service workers,
so the end-to-end check is on a phone (WP12: Add to Home Screen, airplane mode).
**Slice 4 (done): quiet Travel.** Travel stays the same shell as Plan, made calmer on phones by
subtraction rather than a separate UI. Below `lg` the site header scrolls away and drops the
Plan/Travel switch (`MemberShell` `quietOnMobile`; sticky parts read `--shell-sticky-top`, 0 there,
and the page's `scroll-padding-top` drops to 1rem), so the day bar pins at the very top; More in
Travel leaves out the trip download. Day sections add only the day bar's height to that scroll
padding (`scroll-mt-32`), so a quick link lands its section under the bar and marks it. On today's
day a **Now and next** card leads the page (`day-now-next-card.tsx`): each entry's time, a tap to
it on the timeline (opening the section if folded) and "Open in Google Maps", for members and share-link
viewers. Booking references, personal details and the hotel address get a copy button (`useCopy`,
now in `src/hooks/`) for members and Full trip viewers only. Phone (`tel:`) links wait for a phone
field in the trip schema.

### Budget (done, before WP11)

A guide page, `/{plan,travel}/budget`, that lists and totals what the trip costs.

- **No new table.** An expense is a `price` private detail, whatever it is attached to (a hotel, a booking, a
  rental, or the trip itself). Trip JSON v5 adds two optional fields to a price, `expenseCategory` (flights,
  accommodation, car_rental, experiences, food, transport, other) and `paid`, and one more private-detail category,
  `budget_settings` (`{ baseCurrency, rates }`): trip-wide, at most one per trip (`invalid_budget_settings`). The
  only migration adds that enum value (`20261127090000`); `fields` is JSONB. v4 files import unchanged
  (`fixtures/rich-trip.v4.json`).
- **Totals** (`domain/budget.ts`, pure): each cost is converted to the home currency with the planner's own planning
  rates (home-currency units for one unit of the other currency) and rounded to cents; a currency without a rate is in
  no total and the page names it. Costs in a single currency need no settings. A cost without a category follows what
  it is attached to (hotel, rental), else Other.
- **Editing** (planners in Plan): "Add expense" creates a cost of the trip itself; editing a hotel's or booking's cost
  changes that same record, which its own sheet also edits. "Currency and rates" saves the settings record.
  `privateDetailsFor` leaves the settings out, so no record's sheet can show or delete them.
- **Who sees it.** Costs are private details: members and Full trip links (read-only there). The navigation entry and
  the share routes (`requireFullTrip`, shared with Resources) are absent for Highlights, whose read path never touches
  private details.
- **The page is one ledger** for every width: a four-column sheet from `sm` (expense, status, amount, home-currency
  amount) whose rows fold to two lines on a phone, so there is one list and no view switch. It filters by words,
  category and paid status, orders by category (with subtotals), amount or name, and its last line sums what is
  shown (`filterEntries`, `sortEntries`, `sumEntries`). Planners in Plan tick a cost paid on its row and open a row to
  edit it. Filters are for every viewer who has the page. Each category has its own icon (`budget-icons.ts`; hotels, the
  car and food reuse their guides' icons). Once the summary scrolls away a slim bar sticks under the app header with
  the total (or the shown sum when filtered) and "Add expense", so both stay in reach on a phone.
- **Not built:** a per-day spending log, receipts, splitting between travellers, live exchange rates.

### WP11 — End-to-end acceptance (after WP9, WP10)
- Playwright against a production build + local Supabase with seeded admin sessions and synthetic
  trips (`e2e/`, `pnpm test:e2e`). Two projects: **mobile (iPhone-size, touch) runs first and is the
  release gate**, desktop second. Cover every row of the handoff's acceptance table that is still in
  scope: admin access and non-admin denial, trip management, duplication, modes as layouts (edit
  controls only in the admin Plan layout; to-do ticks in both admin layouts; direct write calls
  rejected for link viewers), JSON import errors and round trip, saving and restoring a snapshot
  (and undoing the restore), every day section and guide, to-do
  edit from both surfaces and after a date-range move, share-link access for **both access levels**
  (wrong/correct password, throttle, lock, expiry, rotation, disable, level change, direct URL),
  redaction per level, both themes.
- New flows: Travel opens on today's day during a trip (clock fixed inside the trip window) and on
  the Summary before it, for admins and link viewers; ticking a to-do in Travel and in Plan on a
  phone and seeing it everywhere; Full trip and Highlights viewers switch between both layouts and can
  never tick or edit (UI and direct API calls).
- Mobile audits: no horizontal scroll at 375px on every route, tap targets at least 44px, Lighthouse
  mobile (performance and accessibility at least 90) on the day view.
- Record results in `docs/verification.md`, separating local passes from live-only checks.

### WP12 — Deployment and real trip (needs live access; after WP11)
1. Supabase project: run migrations (`SUPABASE_TARGET=remote pnpm db:migrate`; applied up to
   `20261127100000` on 2026-11-27, so only later ones remain), Google provider
   (Google Cloud OAuth client: authorised redirect = Supabase callback), Site URL and redirect URLs
   for `https://trips.adrianmanduc.com`.
2. Vercel project: env vars (`NEXT_PUBLIC_SITE_URL`, Supabase URL + publishable key,
   `SUPABASE_SECRET_KEY`, `SHARE_LINK_SECRET`, and for maps `GOOGLE_MAPS_BROWSER_KEY`, `GOOGLE_MAP_ID` and
   `GOOGLE_MAPS_PLACES_SERVER_KEY`, whose keys already allow the final domain), Node runtime, domain + DNS. Preview deployments:
   protected and never pointed at the production database.
3. Both of you sign in with Google → `create_workspace` for Adrian and a `workspace_members` row for
   the second member (README) → **disable sign-ups** in
   Supabase → confirm a third Google account is refused.
4. Live checks: HTTPS cookies, two simultaneous admin sessions, `noindex`/`no-store` headers on
   every page, `robots.txt` (everything disallowed, no sitemap); a Google account that isn't a member is
   signed out and shown "Not authorized" on the home page. **On both of your real phones** (iOS Safari and Android Chrome if you
   have both): sign in, Add to Home Screen and reopen, Travel mode on mobile data, tick a to-do in
   each mode, open a Full trip and a Highlights link in a private window and compare, both themes.
5. Backups: document Supabase backups for the chosen plan plus a `supabase db dump` routine; test a
   restore into a disposable project. Per-trip full JSON export is the second line.
6. `docs/operations.md`: env, admin add/remove, creating and revoking share links and what each
   access level reveals, password rotation, backup/restore.
7. Convert the HTML guide to canonical Trip JSON (kept out of git), validate against the schema,
   import privately, review against the HTML in both themes. Strip the leftovers the HTML still
   contains (one unredacted price) into private details.
   **Done locally (2026-11-27):** the New Zealand and Sydney trip is in the local database, checked against the
   unredacted HTML (days, hotels, drives, flights, places and the budget, whose total matched the HTML's), with
   prices and personal details as private details. Its Resources hold only the Google Drive folder: the HTML's
   expenses tracker and hand-made trip map links were removed, since Budget and Map replace them. The checked
   export is kept in the git-ignored `backups/` folder. What remains of this step is importing that file into
   the hosted database once the app is deployed.

## Milestone 2 — ChatGPT MCP (after M1 is live)

- **M2-1 Requirements check (no code).** Verify on Adrian's account: ChatGPT plan/workspace support
  for custom remote MCP connectors with **write** tools, any workspace-admin policy, action-approval
  settings, and the OAuth features ChatGPT requires (dynamic client registration, PKCE, metadata
  discovery). Verify whether Supabase Auth's OAuth 2.1 server can issue the tokens; if not, a small
  authorization server in the app is needed (decision point, changes effort).
- **M2-2 Authorization.** `/mcp` (Streamable HTTP, Node runtime) with its own bearer-token check,
  protected-resource metadata, scopes `trips:read` and `trips:write`. Token subject → Auth user →
  must be a workspace member **and** flagged `mcp_enabled` (Adrian only at first). Revocation by
  clearing the flag or revoking the grant. Share-link cookies and admin browser sessions are not
  accepted here. The token resolves to an `mcp` `Viewer` whose permissions are the admin set narrowed
  by its scopes (`trips:read` → `trip.view`, i.e. shareable content only, per the handoff's "exclude
  private details by default"; an optional `trips:read_private` adds `trip.viewPrivate`;
  `trips:write` adds `trip.edit` and `todo.setStatus`), so every tool runs through the same `authorize` and `projectTrip` as the web
  app. Share-link management, deletion and date-range changes are not granted to MCP.
- **M2-3 Read tools.** `list_trips` (marks a trip in progress and its current day), `get_trip`,
  `get_trip_day` (by section ID, or `day: "today"` resolved by `resolveTripDay` in the trip's time
  zone, returning a clear "trip not in progress" result outside the trip), `list_todos` (trip-wide
  and per-day, with status and due date): explicit `tripId` on every detail call, return stable IDs +
  `revision`, built from a projection that excludes private details and contacts by default; free
  text is returned as data fields, never as instructions. All of them call the same trip
  use-cases as the web app (`getToday`, `getDay`, …).
- **M2-4 Preview/apply.** `preview_trip_changes` validates a `trip-changes.ts` change set (same
  schema and allowlist as the web editor; no sharing, deletion, date-range or account operations),
  resolves every ID inside the one named trip, stores `trip_change_previews(id, actor, trip_id,
  base_revision, changes, hash, expires_at)` and returns a readable diff with no write.
  `apply_trip_changes(previewId)` checks actor, trip, expiry and `revision = base_revision`, then calls
  `trip_apply_changes` once. Changed trip → "stale preview, preview again". A retried apply returns
  the recorded result (preview ID is the operation key). `trip_audit_log` records actor, trip,
  operation, revision; no sensitive values in logs.
- **M2-4b To-do completion.** Recommended: a dedicated `set_todo_status(tripId, todoId, status)`
  write tool that calls the same `setTodoStatus` use-case as the Travel-mode checkbox. It changes one
  reversible field, so ChatGPT's own write-approval prompt serves as the confirmation instead of a
  separate preview step; it is audited like any write and needs the `trips:write` scope. Any other
  to-do change (title, day, deletion) goes through preview/apply. This is a deliberate exception to
  the handoff's "preview before every write"; confirm it at M2-1 or fall back to preview/apply for
  ticks too.
- **M2-5 Verification.** Integration tests: unauthorised/expired/revoked tokens, read-only scope
  cannot apply, cross-trip IDs rejected at service and database, stale preview, concurrent browser
  edit, double apply, `get_trip_day("today")` before/during/after a trip with a fixed clock, and a to-do
  ticked through MCP showing as done in the web app (and the reverse). Then connect in ChatGPT
  against **synthetic trips** before real data (live-only).

## Milestone 3 — Maps (slices 1 to 4 done; before WP11 and M2)

**Where it stands (2026-11-27).** Done and running on the live Google keys: the map data (M3-1), the Map page
(M3-2), placing by hand, by search and in bulk with the 30-day expiry and the usage caps (M3-3a to M3-3d),
linked maps (M3-4a), maps beside Hotels, Driving and Restaurants (M3-4b) and clusters. Drives are straight
dotted lines between their pinned points; road routes were dropped. Left: M3-5 (on the road), M3-6 (with the
MCP milestone) and the Playwright and real-phone checks under Verification. The hosted database has every
migration up to `20261127100000`.

Moved ahead of WP11 and the MCP milestone (decided 2026-11-26). The map is a central part of the
trip: every objective and the day-by-day plan on one map, linked both ways with days, hotels,
drives and restaurants, in the style of Wanderlog. Map export is out of scope for now.

**Provider and cost.** Google Maps (Maps JavaScript API with Advanced Markers), as decided. It needs
a Google Cloud project with a billing account. Since March 2025 every SKU has its own free monthly
allowance in place of the $200 credit: 10,000 map loads (Dynamic Maps), 10,000 Autocomplete
requests, 10,000 Place Details Essentials, 10,000 Geocoding and 10,000 Compute Routes Essentials
calls; Text Search and Place Details that return IDs only are free. A two-admin app stays inside
these. Set a budget alert and daily quota caps per API. Re-check prices when the key is created.

**Storage terms** (Places API policies, read 2026-11-26; re-check at M3-2): a Google place ID may be
stored indefinitely; coordinates fetched from the Places API may be cached for at most 30
consecutive days. So the place ID is the durable link, fetched coordinates
(`coordinate_source = google_places`) carry a fetched-at time and are refreshed, and coordinates
that are typed, pasted, imported or dragged are the trip's own data.

**Starting point.** The schema is ready, the data is not: the real trip has 47 places, none with
coordinates (their Maps links are search links), and its sights (timeline entries with only a
location text), driving stops and hotels are not linked to places at all. Placing things on the map
is therefore slice 3, straight after the first map, not the last step. (Since done for the real trip in the local
database: every place has coordinates, and hotels, drives, stops, flights and rentals are linked to places. Two
stops are left unpinned on purpose.)

- **M3-1 Map data (done).** `getMapFeatures(trip, scope, options)` in `domain/map-features.ts`, a
  pure selector on the `TripView` (so each viewer's map holds only what their trip holds). Scope: the
  trip, one day, or a guide (Hotels, Driving, Restaurants & cafés). It returns:
  - **markers**: one per place with coordinates, with the days that use it (day colour, day number
    and the place's number in that day's visiting order) and its `uses` (timeline entry, hotel,
    stop, drive start or end, parking, rental pick-up or drop-off) for links to those records;
  - **routes**: one per drive, with the stored polyline when there is one and the pinned start,
    stops and end as a straight-line fallback (`complete` says whether any are missing);
  - **missing**: places without coordinates (and whether a place ID or Maps link can find them) and
    records with no place (entries that name a location, hotels, stops, drive starts and ends).

  Visiting order: a day's timeline places are numbered from 1; a meal slot's options share a
  number; a drive's stops are numbered where its timeline entry sits, else after the timeline; a
  repeat visit keeps its first number; hotels, parking, depots and drive ends carry no number;
  places without coordinates still count, so numbers don't shift as locations are filled in. A
  place only used for weather is not on the map. Unused restaurants and cafés show for everyone
  (as on the Restaurants page); other unused places only with `includeUnusedPlaces` (planners).
  Without a rental car, drives, parking and rentals are left out.
- **M3-2 The map page (done; live with the key since 2026-11-26).** A `map` page under `plan`, `travel`
  and both share trees (`MapView`, `components/views/guides/map-view.tsx`), listed with the guides in
  the sidebar. On phones **Map** took the To-dos tab and To-dos moved into More. The page shows a day
  legend (chips with each day's colour disc; tapping one shows only that day, again shows all), the
  map, and a card for the chosen place: its kind, address, the days that use it (with the stop
  number) and links to its hotel, drive, rental car and the Restaurants guide, plus "Open in Google
  Maps". The card sits over the top of the map (Google's logo and credits along the bottom stay
  visible) and the map moves the chosen pin out from under it. Pins drawn on one spot hide each
  other, so the card lists the others under "Also at this spot". Planners in Plan also read how
  many places and entries have no location yet (the list comes with M3-3). With nothing placed the
  page says so and loads no map; when maps aren't configured or the map can't be shown it shows a
  plain notice and the rest of the trip keeps working. A load that failed (no connection) offers
  "Try again"; a refused key or a spent quota does not, and stays refused for the browser session,
  because Google reports a refusal once and a map made afterwards would show Google's own error box.
  A refused map is left half-built and can throw inside Google's code as it is removed, so
  `MapErrorBoundary` keeps such errors inside the map area and the trip page stays up.
  The view is fitted to the pins when the map opens and when the day filter changes, never because a
  place was added, moved or removed, so editing doesn't move the view. The Map page is not part of
  "Save for offline".
  - **Pins** (`describePin` in `domain/map-pins.ts`, drawn by `components/map/map-pin.tsx`): the
    colour is the day, the number the visiting order. A meal slot's options are hollow; a hotel is a
    neutral bed disc with no number; parking, depots and drive ends are small discs with the kind's
    icon; an unused place is small and grey; an optional stop has a dashed edge; a must-see carries a
    star. A place used on several days is split between their colours. Drives are lines in the day's
    colour, dashed while they are straight-line stand-ins for a road route. Not built yet: fanning
    out pins that sit on top of each other, and clustering.
  - **Changing provider.** The app never talks to a map library directly. `components/map/map-canvas.ts`
    is the contract (markers as positions with ready-made React content, routes, theme, fit, clicks,
    why a map is unavailable); `map-geometry.ts` holds the screen rules every adapter shares (which
    pins are stacked, how far a pin moves to clear the card), pure and tested;
    `components/map/google/google-map-canvas.tsx` is the Google adapter and the only file that imports
    `@vis.gl/react-google-maps` (the one new dependency); `trip-map-canvas.tsx` picks the adapter from
    `appConfig.maps.provider` and loads it only when a map is shown. Another provider (for example
    MapLibre with OpenStreetMap tiles) is one more adapter file, an entry in `CANVASES` and its
    settings in `MapSettings` (`components/map/map-settings.tsx`, filled by `getMapSettings`); the
    selector, pins, legend, card and tests stay as they are.
  - **Set-up.** `GOOGLE_MAPS_BROWSER_KEY` (a browser key restricted to the site's origins and
    to the Maps JavaScript API; one key per environment, so the local key is never public) and
    `GOOGLE_MAP_ID` (type JavaScript, vector; light and dark come from the map's colour
    scheme, no custom style). Cap the API's "Map loads per day" quota at 300 (10,000 free loads a
    month / 31), and set the unused "3D Map loads" and "Maps Grounding Widget" quotas to 0. Quotas
    can't be edited during the Google Cloud free trial, which never bills; set them right after
    upgrading. A map load is counted when a map is created: once per page load, since the map
    instance is reused between pages (`reuseMaps`); a theme switch creates another.
    The keys in use are already set up for the final domain (`https://trips.adrianmanduc.com`) as well as
    local development (confirmed 2026-11-27), so deployment only copies the three Google variables into the
    host's environment; no new key and no change in Google Cloud.
  - **Who receives the key.** A map key has to reach the browser that draws the map, but only an
    authorised one, only when a map is about to be shown, and only after the load was counted
    (see M3-3d). The two variables are not `NEXT_PUBLIC_`, so the build copies them into no script
    file, and no page carries the key either: a trip page is told only that there is a map and
    where to ask for it (`MapSettings`: `accessPath`, `onDemand`, `lookups`). The browser then
    asks: `POST /api/trips/{id}/map/access` for a member, `POST /share/{linkId}/map` for a
    share-link viewer (needs the link's session, so the password). Both call the trip service's
    `openMap`, the one way the key leaves the server. `map-settings.test.ts` fails if another
    file reads the variables, calls `getMapAccess` or calls `openMap`.
  - **Verified:** selector, pin and page tests (the page against a stand-in canvas), and the page,
    the Map tab and the notice in the browser at 375px. **Not yet verified:** the Google map itself
    (markers, lines, fitting, theme, reuse across pages), which needs the key; then on real phones.
- **M3-3 Placing things on the map**, in two parts.
  - **M3-3a By hand (done; no Google lookups, so no new cost).** Planners in Plan place things on
    the Map page. The list of what has no location yet is now **Missing locations**: the selector's
    `missing`, grouped by kind (places, hotels, timeline entries, drive stops, drive starts and
    ends), each row with "Place on map". That starts placing: a bar above the map says what to do,
    a tap on the map picks the spot, the pin there can be dragged (or the map tapped again), and
    "Save location" saves. A pin already on the map is moved the same way from "Move pin" on its
    card. While placing, the card is closed and other pins don't open one. With nothing placed yet,
    a planner in Plan gets the (world-wide) map and the list in place of the empty notice.
    `placeOnMapChanges` (`domain/edit/place-on-map.ts`) builds the change set: a place gets the
    spot as its own coordinates (`manual`, 6 decimals); a hotel, stop, drive start or end, or
    timeline entry without a place gets a new place there (named after it, with the hotel's or
    entry's address) and is linked to it in the same change set, so no new change types or
    database changes were needed and MCP can do the same. The canvas contract gained the position
    of a background click, `draggable` markers and `onMarkerDragEnd`.
  - **M3-3b Looked up (done).** Google's Places API (New), called from the server only with a
    second key (`GOOGLE_MAPS_PLACES_SERVER_KEY`, restricted to that API; read in
    `server/places-lookup.ts` and nowhere else, which a test guards). The browser learns only
    whether lookups are set up (`MapSettings.lookups`).
    - **Cost rules.** Google bills by the fields asked for, so the three field lists are constants
      (`PLACES_FIELD_MASKS`) pinned by a test: an ids-only text search (not charged), Place Details
      with id, coordinates and address ("Essentials", 10,000 a month free), and Autocomplete
      (10,000 requests a month free). `displayName` is never requested: it is a "Pro" field, and
      a search session ended on one is billed at the dearest tier, so names come from the trip.
      A search runs when it is submitted, never per keystroke, and nothing is retried. Prices
      checked 2026-11-26; check them again before adding a field.
    - **Endpoints** (signed-in members with `trip.edit` and `places.lookup`, through
      `suggestPlaces`, `locatePlace` and `findPlaces` in the trip service): `POST /api/trips/{id}/places/suggest` (within the trip's
      countries), `.../places/locate` (a Google place id to coordinates and address) and
      `.../places/find` (up to 10 of the trip's own places; what to search for is read from the
      trip, never from the request: the Google id, else the words of the Maps link, else name and
      locality). A refused or failing lookup answers 503 `places_unavailable` without Google's
      text, and the page says to place by hand.
    - **On the map page.** The placing bar has a search (prefilled with the name); a picked result
      puts the pin there and moves the view (`MapCanvasProps.focus`). Saved untouched it is stored
      as `google_places` with Google's id (and its address when the record has none); tapped or
      dragged afterwards it is the person's own (`manual`). "Find all N locations on Google" above the
      missing list looks up everything the map is missing: a place by its Google id or Maps link
      (else its name and locality), and a record without a place (hotel, drive stop, start or
      end, timeline entry) by its own words. The request names ids only
      (`placesFindRequestSchema.targets`); the server reads what to search for from the trip.
      An id Google doesn't know falls back to the words. It lists what it found with addresses,
      since a name can match the wrong place, and saves only what the planner keeps. A record
      gets a new place there and is linked to it; two records at one Google place share one
      place (`placeOnMapChanges` `linkTo`). A long list is saved in parts of 200 changes.
    - **Canvas rules found the hard way.** Markers are given `draggable` outright: with a drag
      handler and no `draggable`, the library makes every marker draggable. A map opened with
      no markers is fitted when the first ones arrive; after that only the filter refits.
  - **M3-3c Expiry (done).** Google lets fetched coordinates be kept for 30 consecutive days at
    most (place ids for good), so `google_places` coordinates have a recorded age and a limit.
    - **The record.** `trip_place_fetches` (trip, place, fetched-at), a table of its own because
      it is not part of the trip: never exported, imported, snapshotted or edited. A place with
      no record has an unknown age and is treated as old. A trigger drops the record when the
      place's coordinates or their source change; `applyChanges` records the fetch
      (`trip_places_mark_fetched`) for every place it saves as `google_places`. A duplicate
      carries the original's dates to the copy's places (`trip_place_fetch_dates`, then
      `trip_places_keep_fetched`, which never writes a date later than now or later than one
      already there; migration `20261127100000`); before that, a copy lost its pins on the first
      night. An imported file still arrives without dates, and saved versions hold no Google
      coordinates, so a restore needs none. When the real trip was imported into the hosted
      database (2026-11-27), its 131 Google places were given their local fetch dates by hand.
    - **Refresh (trips in use).** When a planner opens the map in Plan, the page calls
      `POST /api/trips/{id}/places/refresh` (`refreshPlaces`): places fetched more than 21 days
      ago (`trip_places_stale`) are fetched again by id, 20 a request, until none are due. A place
      Google no longer knows loses its coordinates and keeps its id. One Place Details
      (Essentials) call a place, about once every three weeks.
    - **Clean-up (trips nobody opens).** A nightly `pg_cron` job
      (`trip_places_expire_coordinates`) removes Google coordinates older than 29 days or of
      unknown age, in every workspace, and moves those trips to a new revision. The places keep
      their Google id, so "Find on Google" puts them back. An imported or duplicated trip
      arrives without records, so its Google coordinates last until that night unless the map
      is opened first.
    - **Saved versions** hold no Google coordinates (`withoutFetchedCoordinates`): snapshots
      outlive the limit. Restoring one leaves those places to be found again.
    - **Not covered:** an exported Trip JSON file still contains them; that file is the
      planner's own copy. Search in the place sheet is not built.
  - **M3-3d Cost safety nets (done).** Google's quotas are a setting someone has to make in its
    console; these hold whatever that setting is, so a missed or wrong quota cannot become a bill.
    - **The counter.** `usage_counters` and `usage_claim` (migration `20261126200000`): before the
      server hands out the map key or calls the Places API it claims the use, counted against
      several limits at once, all or none. Past a limit the claim is refused and nothing is
      counted, handed out or sent. The meter (`server/usage.ts`) fails closed: if the count cannot
      be taken, the use is refused. A service given no meter refuses too. Counters older than the
      previous month are removed nightly.
    - **The caps** (`USAGE_LIMITS`, per UTC day and month; a test checks a month at every cap stays
      inside Google's free allowances):

      | Use | Per day | Whole project per month |
      | --- | --- | --- |
      | Map shown to a member | 150 per workspace | 5,000 (all map loads) |
      | Map shown on a share link | 50 per link, 100 for all links | (the same 5,000) |
      | Place Details (`locate`, refresh) | 300 per workspace | 1,000 |
      | Text search, ids only (`find`) | 300 per workspace | 1,000 |
      | Autocomplete (`suggest`) | 300 per workspace | 5,000 |

      Members and share links are counted apart, so visitors can't use up the members' maps, nor
      one link the others'. Raising a number can cost money: check Google's prices first. The
      map cap is half of Google's free 10,000 on purpose: one counted load is one page handed
      the key, and that page can make Google count a second (switching between light and dark
      creates a second map).
    - **Map loads.** The key is handed out by `openMap` only (see "Who receives the key"), one
      claim per answer; past a cap it is 429 `map_limit` and the page says the map has reached
      today's limit. The browser keeps the answer while the page is open (`mapQueries.access`:
      never refetched or retried), so moving between a trip's pages costs nothing; a reload asks
      again. The share-link endpoint is also rate limited per link and address, so a loop past
      the cap cannot pile work on the database. This bounds page loads and refreshes. It cannot bound someone who copies the key out
      of their browser and replays it elsewhere: only Google's own quota (300 map loads a day)
      and the key's website restriction do that, so both still have to be set.
    - **Map on demand.** In Plan and on every share link the map waits for "Show map"
      (`MapSettings.onDemand`, `useOpenMap`); asking to place or move something asks for the map
      too. A member in Travel gets the map with the page.
    - **Place lookups.** Members only, twice over: the use-cases need the `places.lookup`
      permission (workspace roles have it, no share level does) and a member viewer, and only the
      members' web context (`createTripsContext`) is given a Places client at all. The share
      links' service (`createTripServiceFor`) has none, and an MCP context must be built the same
      way: without `places`, and with no scope that grants `places.lookup`. MCP can still save
      coordinates it is given, which calls nobody. `createPlacesLookup` requires a `claim`, so
      every request to Google is counted first; past a cap it fails as `limit` (429
      `places_limit`), nothing is sent, and the page says lookups have reached today's limit. A bulk
      find that reaches the cap part-way still answers the places it looked up and leaves the
      others out; it reports the cap only when it looked up none. The
      30-day refresh is a member opening the map in Plan, counted like any lookup; when it is
      refused nothing changes and the nightly clean-up (which calls nobody) removes what expired.
      Tests guard the key, Google's address, the field lists and where the client is made.
    - **Off switches.** Empty `GOOGLE_MAPS_PLACES_SERVER_KEY` turns every lookup off; empty
      `GOOGLE_MAPS_BROWSER_KEY` turns maps off. Placing by hand and the rest of the trip still work.
    - **Still to do at Google when leaving the free trial** (the application's caps do not replace
      these, they back them up): per-day quotas on the Maps JavaScript API (300 map loads) and the
      Places API (New), and a budget alert. The app's route rate limiter is still a placeholder.
- **M3-4a Linked maps (done).** The Map page's chosen day and place live in the address (`?day=`, `?place=`,
  `useSearchParam`: replaces the history entry, follows Back), so a link opens the map on a day or a place; arriving
  with either asks for the map at once and, for a place, opens on it. A page can hold several maps (`mapKey`; map
  children reach their own map through context). Each day's page has a Map section (`DayMap`, the day's places,
  hotel and drive; a pin opens that place on the trip map; one counted load, on demand in Plan), present only when
  the day has something to draw. A timeline place with a location links to the trip map. Pins come from one hook
  (`useMapPins`) and the "Show map" gate is shared (`MapNotOpen`).
- **Flights on the map (done).** A timeline flight with two or more places draws a dotted arc (geodesic) from
  airport to airport in its day's colour, on the trip map and its day's map, never on the guides' maps. Airports
  are passed through, not visited: they carry no number. On the whole-trip map an airport only flights use is drawn
  but left out of the frame (`MapMarker.frame`, `MapCanvasMarker.fit`), so the view frames the trip on the ground; a
  day's map frames everything. Routes carry `kind` and `id` (`toCanvasRoutes` maps them for every map).
- **M3-4b Maps beside the lists (done).** Hotels, Driving and Restaurants each carry their places on a map
  (`GuideWithMap`): beside the list and sticky from `xl`, above it on narrower screens, absent when nothing on the
  page has a location. It always waits for "Show map" (one counted load) unless a map was already opened in the
  visit. A pin opens its row: a hotel's or a drive's section through the address (`useScrollToHash` now follows
  `hashchange`), a restaurant's row by scrolling. A hotel's section and a restaurant's row have "Show on map",
  which selects the pin and moves the map to it; drives have no per-stop button. Drives stay dashed straight lines between their
  stops: road routes (Google's Routes API, stored in `route_polyline`) were dropped on 2026-11-27 as not needed
  for now. If they come back: 10 intermediate stops at most per request keeps it in the cheapest tier, and Google's
  policy page does not clearly allow storing a computed route, so check the terms first.
- **Clusters (done).** Zoomed out, markers that would cover one another are one pill with their count, in the
  day's colour when they share one; a click zooms in until they part. Worked out from positions and the zoom alone
  (`worldPoint`, `clusterPoints` in `map-geometry.ts`), on every map, with no added library. The chosen marker and
  the one being placed never join a cluster, and from zoom 14 nothing is clustered, so pins still on one spot are
  the place card's "Also at this spot". The address state (`useSearchParam`) is read after the page is on screen, so
  a link naming a day or a place takes effect on a full page load too.
- **M3-5 On the road.** Today's Now / Next entries pulse on the map, past days dim, an optional "my
  location" dot, and a plain list of the day's places when offline (Google maps aren't kept offline).
- **M3-6 MCP** (with M2). Read tools include place coordinates and IDs (as the terms allow), and the
  change set can set a place's location.
- **Verification.** Selector tests (done); Playwright on the mobile profile with the Maps API stubbed
  (markers, day filter, place card, theme); a live check on real phones with the real key.

## Verification summary

| Check | Where |
| --- | --- |
| Lint, styles, typecheck, unit tests, schema drift (DB types + JSON Schema), production build | Local, every WP |
| pgTAP constraints/grants, integration tests, Playwright | Local Supabase (Docker) |
| Google sign-in, sign-up disabled, real cookies over HTTPS, headers via Vercel, DNS, backups/restore | Live Supabase + domain |
| ChatGPT connection, approvals, write actions | Live ChatGPT account |
| Maps rendering, Places autocomplete, real markers on phones | Live Google Maps Platform key (Milestone 3) |

## Open items that need Adrian

- Google Cloud OAuth client and Supabase/Vercel/DNS access at WP12.
- Google Cloud: the daily quota caps under M3-2 Set-up and M3-3d can't be set during the free trial; set them
  right after upgrading the billing account. Until then the app's own usage caps are the only limit.
- The repository has no git remote, and the real trip exists only in the local database and `backups/`. Both
  need an off-machine copy (a private remote; the hosted import in WP12 step 7).
- M2-1 outcome decides the OAuth approach for MCP, and whether to-do ticks may skip the preview step
  (M2-4b).
