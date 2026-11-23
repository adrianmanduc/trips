# Decisions that override the handoff

The files in this folder are the original product handoff. Where this table
differs from them, this table wins. The work-package plan is in
[../implementation-plan.md](../implementation-plan.md).

| Topic | Decision | Effect on the handoff |
| --- | --- | --- |
| Admin sign-in | **Google only.** No email code or magic link, no `/sign-up`, no captcha, no self-service account deletion. | No password or recovery flow. |
| Admin provisioning | Both admins sign in with Google once after deploy. Their Auth user IDs are inserted into `app_admins` with SQL, then sign-up is disabled in the Supabase dashboard. | Replaces "provision out of band". A signed-in non-admin sees a generic "no access" page. |
| Signed-out behaviour | `/` is a minimal branded page with **no links**. Admin URLs redirect to `/sign-in?redirectTo=…`. `/sign-in` is linked nowhere and absent from `robots.txt` and the sitemap. | The handoff said `/` redirects to sign-in. |
| Hosting | **Vercel** and **hosted Supabase**. | No Dockerfile, Compose, reverse proxy or trusted-proxy work. Headers are set by the app. |
| Theme and brand | Light **and** dark, system default, toggle in every shell. Branded **TRIPS** with the dot-matrix kit in [docs/brand](../brand/README.md): brand colour Sky Deep `#007A93` (light) and Sky `#2EE6FF` (dark) on Ink/Paper neutrals. | New. Replaces the earlier teal-green proposal. |
| Day extras in v1 | Timeline priority chips, free-text time labels and a must-see filter; per-day bookings (note plus items with status); meal slots linking to several venues; theme tag, rhythm note, pace pill, overnight chip. | Extends schema, JSON and views. |
| Guide extras in v1 | Driving stops with parking tips, notes, copy-stops and map links; full accommodation details; external links on records; to-do categories, due dates and an urgent flag. | Driving "legs" become ordered **stops**. |
| Expenses | Deferred. Prices stay private details. | — |
| Legacy import | **Dropped.** Canonical Trip JSON v1 only; no resource-omission preview. | Removes the legacy normalisation rules in `02-TRIP-JSON.md`. |
| Real trip | After deploy, the HTML guide is converted to canonical Trip JSON and imported privately. Committed fixtures stay synthetic. | Replaces the "January draft from brief". |
| Guest session | 7 days. | — |
| Guest disclosure | Stay name, area, dates, check-in/out windows, **street address and directions/pin links**; booking items as name and status only. Never: prices, booking references, reservation links, booking detail lines or notes, personal details, private notes or to-dos. | — |

Left out of v1 unless requested: expense tracker, region grouping of days,
maps and KML, trip resources, print stylesheet, a per-day generic resources
panel. Rental-car alerts, trip-update and decision notes are notes with a kind
(`tip`, `warning`, `decision`).
