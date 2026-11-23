# Access and sharing

## Admin access

Provision exactly two identities out of band in Supabase Auth and grant their Auth UUIDs admin access. Use explicit server-side authorization for both accounts. Disable public sign-up and anonymous sign-in at the provider. Keep user creation, invites, and role changes outside the app. Configure sign-in and recovery for the two existing accounts. Keep privileged keys and admin provisioning credentials on the server or with the operator.

Require an active admin session on every admin page, data request, mutation, and full export. Require same-origin browser mutations and apply the database authorization rules in the [data model](05-DATA-MODEL.md). An arbitrary authenticated identity has no app access.

## Routes

| Route | Contract |
| --- | --- |
| `/sign-in` | Generic sign-in and required Auth callbacks. Exposes no trip data or sign-up action. |
| `/` | Shared admin trip list with create and import actions. Signed-out users go to sign-in. |
| `/trips/<tripid>/plan` | Authorized admin editor and trip management. |
| `/trips/<tripid>/travel` | Authorized admin read-only view. |
| `/trips/<tripid>/export` | Authorized canonical JSON download. |
| `/share/<tripid>` | The only guest-facing trip page. A share must be enabled and the guest must enter its password in a new guest session. Unknown and disabled shares use a generic unavailable page. Nest guest unlock and lock actions under this path. |

Trips start with sharing disabled. In Plan mode either admin can enable sharing by setting a per-trip password, copy the link, rotate the password, or disable access. Use an opaque trip UUID in the URL. Keep the password out of URLs and logs.

Store only the salted password hash and use a maintained Argon2id implementation. Bound password input and throttle attempts by trip and source, with a global ceiling. Check the trusted proxy configuration before using forwarded addresses. Issue a short-lived signed cookie scoped to the trip with Secure, HttpOnly, and SameSite attributes. Use separate credentials and audiences for admin and guest access. Validate the share ID, session expiry, and current share revision on each guest data request. Rotation and disabling invalidate outstanding grants. Browser lock clears this browser's guest cookie.

## Guest disclosure and indexing

Construct the guest projection on the server from an explicit field allowlist. Use it for the page and the browser's redacted download. Filter notes and to-dos by visibility before building the day view, Trip To-dos, or other derived content. Project linked places, accommodations, and driving plans through the same guest allowlist. Keep prices, booking references, personal and contact details, private notes, and credentials out of the guest projection. Provide a Plan-mode guest preview rendered from the same projection so admins can review shared wording.

Use generic titles and previews for locked links. Set `X-Robots-Tag: noindex, nofollow` on share responses, including the password gate, and leave share URLs out of sitemaps. Allow crawlers to fetch the generic gate and see the indexing directive. The gate still requires a password before trip data is served. Use private, no-store caching for protected responses through the reverse proxy. Avoid leaking trip content in navigation payloads, metadata, markup, or browser persistence outside the authorized projection.

- [Google Search Central on noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
- [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [Supabase Auth configuration](https://supabase.com/docs/guides/local-development/cli/config)
