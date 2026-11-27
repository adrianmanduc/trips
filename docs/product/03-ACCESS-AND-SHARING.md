# Access and sharing

## Admin access

Provision exactly two identities out of band in Supabase Auth and grant their Auth UUIDs admin access. Use explicit server-side authorization for both accounts. Disable public sign-up and anonymous sign-in at the provider. Keep user creation, invites, and role changes outside the app. Configure sign-in and recovery for the two existing accounts. Keep privileged keys and admin provisioning credentials on the server or with the operator.

Require an active admin session on every admin page, data request, mutation, and full export. Require same-origin browser mutations and apply the database authorization rules in the [data model](05-DATA-MODEL.md). An arbitrary authenticated identity has no app access.

## Routes

| Route | Contract |
| --- | --- |
| `/sign-in` | Generic sign-in for a signed-out visit to a member page. Exposes no trip data or sign-up action. |
| `/api/auth/callback` | Ends Google sign-in: a workspace member goes on; any other account is signed out and sent to `/?error=no_access` ("Not authorized"), a failed sign-in to `/?error=auth_callback`. |
| `/` | Shared admin trip list with create and import actions. Signed out: the branded home page with "Continue with Google", and "Not authorized" after an account that isn't a member tried. |
| `/trips/<tripid>/plan` | Authorized admin editor and trip management. |
| `/trips/<tripid>/travel` | Authorized admin read-only view. |
| `/trips/<tripid>/export` | Authorized canonical JSON download. |
| `/trips/<tripid>/preview/<full\|highlights>/travel/…` | Planners only: every page of the trip read through a share level's projection, to check what a link shows. Links stay inside the preview; a marker on every page leads back to Settings. |
| `/share/<linkid>` | The password gate of one share link. Whenever the gate opens without an error (a first visit, after Lock, or once a session has ended), it starts on a splash of the TRIPS logo drawing itself (as on the home page), which lifts after about three seconds or at a tap or key; it is skipped after a wrong password and for reduced motion, and a browser still holding the link's session goes straight to the trip. Unknown, disabled, expired and deleted links all show the same generic unavailable page. Unlock (`POST …/unlock`) and Lock (`POST …/lock`) are nested here. |
| `/share/<linkid>/{travel,plan}/…` | The trip's Travel and Plan pages, read-only, for a browser holding this link's session; otherwise the gate. Opens on today's day while the trip is in progress. No Settings, and no Plan/Travel switch: viewers stay in the layout their link opens. Full trip links list Resources as a guide (members find it in Settings) and the Budget, read-only; Highlights links have neither page. Maps show on both levels, with the map key sent only when an unlocked viewer asks to show a map (`POST /share/<linkid>/map`, counted against the link's daily limit); the gate and the pages themselves never contain it. |
| `/share/<linkid>/download` | The trip as a file, exactly as this link's viewer sees it, in a `trip-share` envelope that import refuses. The viewer's Download link is hidden for now; the route still answers. |

A trip can have several share links, each with its own opaque UUID, name, password and access level (**Full trip** or **Highlights**). Planners manage them in Settings: create (live at once, with a suggested passphrase they may replace), rename, change level, switch on or off, set a new password, delete, and preview each level. The link and password are shown once; only an argon2id hash is stored. Keep passwords out of URLs and logs.

Bound password input and throttle attempts: first per source across the site, then per link and source, per link, and a site-wide ceiling. A link that isn't open fails like a wrong password without hashing. Forwarded addresses are trusted as Vercel sets them; review this on any other host. A successful unlock sets a 7-day signed cookie (HMAC with `SHARE_LINK_SECRET`) scoped to `/share/<linkid>`, with Secure, HttpOnly and SameSite=Lax, and records "last opened". Every request checks the signature, audience, expiry, link id and the link's current revision and level; a level change, a new password or switching the link off ends open sessions. Lock clears this browser's cookie. Member sessions and link sessions never share credentials.

## Viewer disclosure and indexing

Link viewers read the trip through the server-side projection (`src/features/trips/domain/project-trip.ts`). Highlights is built from an explicit field allowlist, after the database's own filtered read: notes and to-dos are filtered by visibility before any page derives from them, and hotels, rentals and booking items keep only shareable fields. Prices, booking references and details, reservation links, booking notes, personal details, private notes and to-dos, and resources never reach a Highlights page, payload or download. Full trip shows everything, read-only. Viewers never see a level name or any sign that something was left out. The trip is loaded on the server and handed to the shell, so nothing goes into the browser's query cache. Trip snapshots (saved versions in Settings) hold the whole trip, private details included: only members who may edit the trip reach them, and link viewers of either level never do. Pages kept for offline reading are members' only too: the service worker never stores a share-link page, so nothing a viewer sees stays on their device.

Use generic titles and previews for the gate. Every `/share/*` response sends `Cache-Control: private, no-store`. Like every page of the site, it also sends `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex`, and `robots.txt` asks all crawlers to fetch nothing; there is no sitemap. The gate requires the password before any trip data is served. Integration tests (`src/features/share/server/share.int.test.ts`) unlock real links against the local database and check that a Highlights download holds no private sentinel value while a Full trip one holds them all.

- [Google Search Central on noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
- [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [Supabase Auth configuration](https://supabase.com/docs/guides/local-development/cli/config)
