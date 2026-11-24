# Trip Planner

Build day-by-day itineraries, track bookings and keep every trip detail in one place.

## Stack

- Next.js App Router, React 19 with the React Compiler, strict TypeScript, Tailwind CSS v4 with semantic tokens, shadcn components on Base UI, react-hook-form and zod.
- TanStack Query (`queryOptions` factories, optimistic updates, lazy devtools). Pages prefetch on the server and hydrate the cache, or leave loading to the browser, per page in `appConfig.dataLoading`.
- next-intl with typed message namespaces and shared date and number formats.
- Supabase SSR clients (server, proxy, service role; browser code never talks to Supabase directly), local stack config and generated database types.
- Supabase Auth with Google sign-in only, workspace membership checked server-side, proxy-protected routes and same-origin checks on API writes.
- Workspaces as the tenant boundary: every trip belongs to one, and every trip function is scoped to the caller's workspace.

Product scope lives in [docs/product/](docs/product/) (the original handoff plus [DECISIONS.md](docs/product/DECISIONS.md)), and the work-package plan in [docs/implementation-plan.md](docs/implementation-plan.md).

Tooling: ESLint, Stylelint, Vitest with Testing Library, Husky, lint-staged and commitlint.

## Getting started

Requires Node.js 24 or newer and pnpm.

1. Install dependencies: `pnpm install`.
2. Copy `.env.example` to `.env.local` and fill in the values.
3. Create a project at https://supabase.com and link it with `pnpm db:link`, then copy its URL, publishable key and secret key (Project Settings > API) into `.env.local`.
4. Apply the migrations to the linked project with `pnpm db:migrate --yes-remote` (the scripts default to the local stack; see [Database](#database)).
5. In the Supabase dashboard, add `http://localhost:3090/**` to the redirect URLs (Authentication > URL Configuration) and enable the Google provider with an OAuth client from Google Cloud (locally: `[auth.external.google]` in `supabase/config.toml`).
6. Start the dev server with `pnpm dev`.
7. Sign in at http://localhost:3090/sign-in with Google. The page is linked from nowhere in the UI, so type or bookmark it.
8. Create your workspace, otherwise you only see the "No access" screen. In the SQL editor (or `psql` for the local stack):

   ```sql
   select public.create_workspace('Trips', id) from auth.users where email = '<YOUR_GOOGLE_EMAIL>';
   ```

9. Brand assets follow the TRIPS kit in [docs/brand/](docs/brand/README.md); the logo is `src/components/ui/logo.tsx`.
10. Preview the component system at http://localhost:3090/dev/theme-playground (development only).
11. To look at signed-in pages without Google, run `pnpm dev:local` (needs `pnpm db:start`) and open
    http://localhost:3091/api/dev/sign-in. It runs a second dev server against the **local** stack,
    signs in as a test account (`dev-user@trips.test`, its own workspace) and seeds two trips on
    first use: the synthetic test trip, or your own trip when a git-ignored
    `src/features/trips/server/dev-trip.local.json` (canonical Trip JSON, private details removed)
    exists, plus a copy of it in progress today. Add `?reseed=1` to replace them after changing that
    file. The route exists only in development and refuses any hosted Supabase project.

## Access and workspaces

- Google is the only sign-in method. There is no sign-up page; the first Google sign-in creates the Auth user while sign-up is enabled in Supabase.
- An account can use the app only as a member of a workspace (`public.workspace_members`, role `owner` or `admin`). Every other signed-in account sees a generic "No access" screen and every member API returns 403.
- Trips belong to a workspace. Members see and edit only their workspace's trips; another workspace's trip is "not found".
- Add a second member to your workspace:

  ```sql
  insert into public.workspace_members (workspace_id, user_id, role)
  select w.id, u.id, 'admin'
  from public.workspaces w, auth.users u
  where w.name = 'Trips' and u.email = '<THEIR_GOOGLE_EMAIL>';
  ```

- Remove a member by deleting their row. Production bootstrap: both members sign in with Google once, create the workspace and add the second member as above, then turn off **Allow new users to sign up** (Authentication > Sign In / Providers).
- Upgrading a database that still has `app_admins`: the workspaces migration moves every listed admin into one "Trips" workspace as owner, then drops `app_admins`.

## Before launch

- [ ] Consider a separate Supabase project for production, so development data and tests never touch it.
- [ ] In the hosted Supabase project, set the Site URL to your production URL and add `<your site>/**` to the redirect URLs (Authentication > URL Configuration).
- [ ] Add the production Supabase callback URL to the Google OAuth client's authorised redirect URIs.
- [ ] After both of you are workspace members, disable sign-ups in Supabase and confirm a third Google account is refused.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm dev:local` | Second dev server on port 3091 against the local stack, with the dev sign-in |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | ESLint (formatting included) |
| `pnpm lint:styles` | Stylelint for CSS |
| `pnpm typecheck` | Generate route types and run `tsc` |
| `pnpm test` | Run the Vitest suite once |
| `pnpm test:watch` | Vitest in watch mode |
| `pnpm db:link` | Link the hosted Supabase project |
| `pnpm db:start` | Start the local Supabase stack (Docker) |
| `pnpm db:stop` | Stop the local Supabase stack |
| `pnpm db:migrate` | Apply pending migrations to the `SUPABASE_TARGET` database (`--yes-remote` required for the hosted one) |
| `pnpm db:reset` | Rebuild the local database from migrations (local target only) |
| `pnpm db:types` | Regenerate `src/types/database.ts` from the `SUPABASE_TARGET` database |
| `pnpm db:drift` | Regenerate the types from the local stack and fail if they differ from the committed file |
| `pnpm test:db` | Run the pgTAP database tests in `supabase/tests` (local stack only) |
| `pnpm schema:generate` | Regenerate `schemas/trip.v1.schema.json` from the Trip JSON schema |
| `pnpm test:int` | Run the `*.int.test.ts` integration tests against the local stack (reads its URL and key from `supabase status`) |

## Project structure

```text
src/
  app/                 Routes and route groups (thin files)
    page.tsx           Home: trip list for members, "No access" for other accounts, bare brand page when signed out
    (auth)/            Sign-in (Google) and /api/auth/*
    (account)/         /api/account/* (preferences)
    (trips)/           /api/trips/* and /trips/[tripId]/export
    dev/               Development-only pages (theme playground)
  components/          UI primitives (ui/), providers and shared widgets (common/), layout, design-system/ (theme playground)
  features/            Feature folders: api/ (browser), server/ (server-only), domain/, schema/, components/, pages/
    access/            Viewer, permissions, authorize (generic; no trip imports)
    trips/             Trip JSON contract, domain logic, use-cases, repository
  hooks/               Cross-feature hooks
  i18n/                Message registry and next-intl config
  lib/                 api (route handler, rate limit), http, logger, storage, supabase
  styles/              Tailwind entry and design tokens
  proxy.ts             Request proxy: session refresh and route protection (rules in lib/proxy-rules.ts)
messages/en/           Application copy, one file per namespace
supabase/              Local config and migrations
docs/agent-rules/      Conventions for humans and AI agents
docs/product/          Product handoff and the decisions that override it
```

Feature folders follow the layout in [docs/agent-rules/project-architecture.md](docs/agent-rules/project-architecture.md).

## Database

The `db:*` scripts work against the database `SUPABASE_TARGET` points at, set in `.env.local`. It defaults to `local`:

- `local`: the Docker stack started with `pnpm db:start`, configured in `supabase/config.toml`. All tests and `db:drift` always use it.
- `remote`: the hosted project linked with `pnpm db:link`. `pnpm db:migrate` needs `--yes-remote` to change it, and `db:reset` refuses it.

Schema changes are SQL migrations in `supabase/migrations/`, named with a timestamp later than every existing one (and not in the future). After adding one:

1. Apply it with `pnpm db:migrate`.
2. Regenerate `src/types/database.ts` with `pnpm db:types`. The output is formatted for you.

`pnpm db:reset` rebuilds the local database from scratch and refuses to touch the hosted one.

The local stack uses ports 55321–55329 (API on 55321, database on 55322, Studio on 55323) so it can run beside other local Supabase projects.

Trip data is reachable only through the service role: browser roles have no table grants and RLS has no policies. Every trip function in `supabase/migrations/20261123000400_create_trip_functions.sql` takes the caller's workspace and raises `TR404` (not found, another workspace's trip or another trip's record), `TR409` (stale revision or version, or an id already in use) or `TR422` (invalid change). Change sets insert, update or delete; nothing is upserted. Before writing, the server applies a change set to the trip in memory and validates the result as Trip JSON, so a stored trip always exports and imports again. `pnpm test:db` covers same-trip foreign keys, tenancy, access and those functions.

Browser code never queries tables directly: it calls `/api/...` routes, and server repositories map rows to DTOs.

## Conventions

- Copy lives in `messages/en/*.json`, never hard-coded in components.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/); a commit hook checks them.
- [AGENTS.md](AGENTS.md) and `docs/agent-rules/` describe the conventions for AI coding agents; `CLAUDE.md` and `.cursor/rules/` point to them.
