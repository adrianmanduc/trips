# Build and verify

1. **Scaffold.** Follow repository conventions. For a new repo use pnpm, strict TypeScript, Next.js App Router, and a supported Node LTS. Keep validation, projections, data access, and authorization outside UI components. Pin the runtime and commit the lockfile.
2. **Set up Supabase.** Add migrations, role restrictions, and fixtures. Configure sign-in for the two pre-provisioned admins and disable sign-up. Implement the transactional trip service and test authorization before exposing the editor.
3. **Build the admin workflows.** Implement trip listing, create, duplicate, import preview, Plan and Travel modes, editing, reorder, date-range preview and confirmation, confirmed deletion, and canonical export.
4. **Build shared views.** Build Summary, itinerary, Accommodations, Driving guide, Restaurants and cafés, and Trip To-dos from the same underlying data. Build the full day detail and in-app links. Compare the result with the current HTML when supplied. Add the guest password gate, server projection, lock, redacted browser download, and admin share settings.
5. **Package for self-hosting.** Retain the Dockerfile and Compose approach for the application. Document HTTPS reverse proxy and cache settings for trips.adrianmanduc.com, required app and Supabase configuration, admin provisioning and recovery, password rotation, database backups, and restore. Test the production build against a disposable Supabase environment. Configure the real domain and live project during implementation and deployment.

## Acceptance checks

| Area | Required coverage |
| --- | --- |
| Admin access | Both approved accounts can sign in and access the same trips. Signed-out visitors and signed-in non-admins cannot read, export, or mutate admin data. Public signup and self-service invitations fail. |
| Trip management | Create two trips. Edit one without affecting the other. Cancel and confirm deletion and date changes. Check that out-of-range days keep their content and that a concurrent change invalidates a stale confirmation. A deleted trip's link immediately stops working. |
| Duplication | Copy a trip with linked days, accommodations, drive plans, places, notes, to-dos, and private details. Check that internal shared references stay shared inside the copy. Edit the copy’s accommodation, change a to-do, and delete a copied entity. Verify the original is unchanged and cross-trip references fail at the database boundary. Check atomic rollback, repeated submissions, and fresh disabled sharing. |
| Modes | Verify direct access to Plan and Travel, responsive layout, and that every editable entity and to-do control is read-only in Travel. Confirm server-side write authorization independent of navigation. |
| JSON | Import valid canonical and supported legacy v1 fixtures. Show useful errors for malformed input, unknown versions, dangling IDs, invalid or ambiguous dates, and guest snapshots. Verify atomic rollback, double-submit handling, remapped references, sharing disabled on imports, and canonical export/import round trips. |
| Sections | Verify every listed day section, including empty optional states, multi-day accommodation links, driving plan links, timeline links to restaurants and attractions, and a weather place. Add and edit trip-wide and day tasks from Trip To-dos. Follow a task link to its day, edit it there, and verify a single task and shared completion state after moving the day outside the date range. |
| Guest access | Verify wrong and correct passwords, throttling, lock, expiry, tampered grants, cross-trip isolation, rotation, disabling, and direct URL access. Verify noindex and cache headers through the proxy and absence from sitemaps. |
| Redaction | Use synthetic sensitive values and confirm they appear only in authorized admin responses. Inspect guest HTML, navigation responses, metadata, and downloads. Compare the guest download with the guest projection and test private notes and to-dos across both guest views. |
| Deployment | Verify clean build, migration, restart, two independent browser sessions, HTTPS cookies, and backup restoration. Create the real draft privately from the trip brief when the implementation environment is ready. |

Plan the [ChatGPT MCP milestone](06-CHATGPT-MCP.md) separately and share the core trip services so the future adapter can reuse v1 authorization, validation, and transactions.

Run formatting and lint checks, type checks, schema drift checks, tests, and a production build. Exercise the main flows in Playwright using synthetic trips. Record what passed and any deployment checks that require live access.

- [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting)
