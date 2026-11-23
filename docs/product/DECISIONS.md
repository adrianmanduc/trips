# Decisions that override the handoff

The files in this folder are the original product handoff. Where this table
differs from them, this table wins. The work-package plan is in
[../implementation-plan.md](../implementation-plan.md).

| Topic | Decision | Effect on the handoff |
| --- | --- | --- |
| Admin sign-in | **Google only.** No email code or magic link, no `/sign-up`, no captcha, no self-service account deletion. | No password or recovery flow. |
| Admin provisioning | Both admins sign in with Google once after deploy. One creates the workspace and adds the other as a member with SQL (see README), then sign-up is disabled in the Supabase dashboard. | Replaces "provision out of band". A signed-in account in no workspace sees a generic "no access" page. |
| Tenancy | Workspaces from the start, because the app may become a SaaS. Every trip belongs to one workspace; its members (roles `owner`, `admin`) are the admins of its trips. Another workspace's trips do not exist for them. v1: one workspace, no switcher, no sign-up. | Replaces the handoff's global admin allowlist (`app_admins`). |
| Signed-out behaviour | `/` is a minimal branded page with **no links**. Admin URLs redirect to `/sign-in?redirectTo=…`. `/sign-in` is linked nowhere and absent from `robots.txt` and the sitemap. | The handoff said `/` redirects to sign-in. |
| Hosting | **Vercel** and **hosted Supabase**. | No Dockerfile, Compose, reverse proxy or trusted-proxy work. Headers are set by the app. |
| Theme and brand | Light **and** dark, system default, toggle in every shell. Branded **TRIPS** with the dot-matrix kit in [docs/brand](../brand/README.md): brand colour Sky Deep `#007A93` (light) and Sky `#2EE6FF` (dark) on Ink/Paper neutrals. | New. Replaces the earlier teal-green proposal. |
| Day extras in v1 | Timeline priority chips, free-text time labels and a must-see filter; per-day bookings (note plus items with status); meal slots linking to several venues; theme tag, rhythm note, pace pill, overnight chip. | Extends schema, JSON and views. |
| Guide extras in v1 | Driving stops with parking tips, notes, copy-stops and map links; full accommodation details; external links on records; to-do categories, due dates and an urgent flag. | Driving "legs" become ordered **stops**. |
| Expenses | Deferred. Prices stay private details. | — |
| Trip resources | A Resources page per trip: an ordered list of titled external links (v1: a Google Drive folder). Admins manage it in Plan mode; admins and Full trip viewers see it; Highlights viewers don't get the page or its menu entry. A generic link list, so files or other kinds can come later. | The handoff deferred trip resources. |
| Maps | Milestone 3 (V2): embedded Google Maps (Maps JavaScript API, Advanced Markers) with custom day-coloured markers, Wanderlog-style. Prepared in v1: every location is a place row with optional coordinates and Google place ID, day colours and place-kind icons are used throughout, and layouts leave room for a map. | The handoff deferred day maps. |
| Legacy import | **Dropped.** Canonical Trip JSON v1 only; no resource-omission preview. | Removes the legacy normalisation rules in `02-TRIP-JSON.md`. |
| Real trip | After deploy, the HTML guide is converted to canonical Trip JSON and imported privately. Committed fixtures stay synthetic. | Replaces the "January draft from brief". |
| Share links | A trip can have several share links, each with its own URL (`/share/<link-id>`), name, password and **access level**. v1 has two levels: **Full trip** and **Highlights**. Links are rotated, disabled or deleted individually. Access is modelled as viewer → permissions → projection (plan: "Access model"), so new levels, per-person links, expiry or named viewer accounts can be added later. | Replaces one guest share per trip at `/share/<tripid>`. |
| Level names | Shown to admins only, named after what the link shows: **Full trip** and **Highlights**. Viewers never see a level name or any sign that something was left out: no placeholders, locked sections, empty headers or counts that include hidden items. | — |
| Full trip access level | Sees everything in the trip, unredacted, including Resources: prices, booking references and reservation links, personal details, private notes and to-dos. View only. Never sees share links, passwords or admin data. | New. |
| Highlights access level | Sees shareable content only: stay name, area, dates, check-in/out windows, street address and directions/pin links; booking items as name and status only. Never: prices, booking references, reservation links, booking detail lines or notes, personal details, private notes or to-dos. View only. | Was the single guest view. |
| Viewer session | 7 days per link, per browser. Rotating, disabling or changing a link's access level ends its sessions. | — |
| Modes are views | Plan and Travel are two layouts of the same trip. Admins and every link viewer can switch between them. Permissions come only from the access level: admins edit in Plan (edit controls appear only there) and tick to-dos in both; link viewers are read-only in both. | The handoff tied Plan to admins and made Travel fully read-only. |
| **Mobile first** | The phone is the primary device. Every screen is designed and accepted at 375px width first; thumb-reach navigation, 44px touch targets, fast on mobile data, installable to the home screen. Details in the plan's "Mobile-first principles". | The handoff asked only for mobile-friendly layouts. |
| To-do completion | Admins mark to-dos done or not done in both Plan and Travel (status only; other to-do changes are Plan editing). Link viewers cannot change to-dos at any v1 access level. | The handoff made every to-do control read-only in Travel. |
| Travel opens on today | While the trip is in progress (in the trip's time zone), Travel mode opens on today's day for admins and link viewers; otherwise on the Summary. Share links open in Travel mode. | Strengthens "surface the current day". |
| MCP parity | Every capability is a trip-service use-case with a typed input, so MCP can expose it. MCP connections resolve to a viewer with scope-limited permissions and go through the same authorization and projection. MCP can read today's day and mark to-dos done. | Extends `06-CHATGPT-MCP.md`. |

Left out of v1 unless requested: expense tracker, region grouping of days,
maps and KML (Milestone 3), print stylesheet, a per-day generic resources
panel. Rental-car alerts, trip-update and decision notes are notes with a kind
(`tip`, `warning`, `decision`).
