# Trip Planner

Build day-by-day itineraries, track bookings and keep every trip detail in one place.

## Stack

- Next.js App Router, React 19 with the React Compiler, strict TypeScript, Tailwind CSS v4 with semantic tokens, shadcn components on Base UI, react-hook-form and zod.
- TanStack Query with a per-request server client, `queryOptions` factories and lazy devtools.
- next-intl with typed message namespaces and shared date and number formats.
- Supabase SSR clients (browser, server, proxy, service role), local stack config and generated database types.
- Supabase Auth with Google sign-in only, an `app_admins` allowlist checked server-side, proxy-protected routes, same-origin checks on API writes and user preferences.

Product scope lives in [docs/product/](docs/product/) (the original handoff plus [DECISIONS.md](docs/product/DECISIONS.md)), and the work-package plan in [docs/implementation-plan.md](docs/implementation-plan.md).

Tooling: ESLint, Stylelint, Vitest with Testing Library, Husky, lint-staged and commitlint.

## Getting started

Requires Node.js 24 or newer and pnpm.

1. Install dependencies: `pnpm install`.
2. Copy `.env.example` to `.env.local` and fill in the values.
3. Create a project at https://supabase.com and link it with `pnpm db:link`, then copy its URL, publishable key and secret key (Project Settings > API) into `.env.local`.
4. Apply the migrations to the linked project with `pnpm db:migrate`.
5. In the Supabase dashboard, add `http://localhost:3090/**` to the redirect URLs (Authentication > URL Configuration) and enable the Google provider with an OAuth client from Google Cloud (locally: `[auth.external.google]` in `supabase/config.toml`).
6. Start the dev server with `pnpm dev`.
7. Sign in at http://localhost:3090/sign-in with Google. The page is linked from nowhere in the UI, so type or bookmark it.
8. Grant yourself admin access, otherwise you only see the "No access" screen. In the SQL editor (or `psql` for the local stack):

   ```sql
   insert into public.app_admins (user_id)
   select id from auth.users where email = '<YOUR_GOOGLE_EMAIL>';
   ```

9. Brand assets follow the TRIPS kit in [docs/brand/](docs/brand/README.md); the logo is `src/components/ui/logo.tsx`.
10. Preview the component system at http://localhost:3090/dev/theme-playground (development only).

## Admin access

- Google is the only sign-in method. There is no sign-up page; the first Google sign-in creates the Auth user while sign-up is enabled in Supabase.
- An account can use the app only if its Auth user ID is in `public.app_admins`. Every other signed-in account sees a generic "No access" screen and every admin API returns 403.
- Production bootstrap: both admins sign in with Google once, insert both rows as above, then turn off **Allow new users to sign up** (Authentication > Sign In / Providers). Remove an admin by deleting their row.

## Before launch

- [ ] Consider a separate Supabase project for production, so development data and tests never touch it.
- [ ] In the hosted Supabase project, set the Site URL to your production URL and add `<your site>/**` to the redirect URLs (Authentication > URL Configuration).
- [ ] Add the production Supabase callback URL to the Google OAuth client's authorised redirect URIs.
- [ ] After both admins are in `app_admins`, disable sign-ups in Supabase and confirm a third Google account is refused.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the dev server |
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
| `pnpm db:migrate` | Apply pending migrations to the `SUPABASE_TARGET` database |
| `pnpm db:reset` | Rebuild the local database from migrations (local target only) |
| `pnpm db:types` | Regenerate `src/types/database.ts` from the `SUPABASE_TARGET` database |
| `pnpm db:drift` | Regenerate the types and fail if they differ from the committed file |
| `pnpm test:db` | Run the pgTAP database tests in `supabase/tests` (local stack only) |
| `pnpm schema:generate` | Regenerate `schemas/trip.v1.schema.json` from the Trip JSON schema |

## Project structure

```text
src/
  app/                 Routes and route groups (thin files)
    page.tsx           Home: trip list for admins, "No access" for other accounts, bare brand page when signed out
    (auth)/            Sign-in (Google) and /api/auth/*
    (account)/         /api/account/* (preferences)
    dev/               Development-only pages (theme playground)
  components/          UI primitives (ui/), providers, layout
  features/            Feature folders: api/, components/, pages/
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

The `db:*` scripts work against the database `SUPABASE_TARGET` points at, set in `.env.local`. This project starts with `remote`:

- `remote`: the hosted project linked with `pnpm db:link`. No Docker needed.
- `local`: the Docker stack started with `pnpm db:start`, configured in `supabase/config.toml`.

Schema changes are SQL migrations in `supabase/migrations/`. After adding one:

1. Apply it with `pnpm db:migrate`.
2. Regenerate `src/types/database.ts` with `pnpm db:types`. The output is formatted for you.

`pnpm db:reset` rebuilds the local database from scratch and refuses to touch the hosted one.

The local stack uses ports 55321–55329 (API on 55321, database on 55322, Studio on 55323) so it can run beside other local Supabase projects.

Trip data is reachable only through the service role: browser roles have no table grants and RLS has no policies. Multi-row writes go through the `trip_*` database functions in `supabase/migrations/20261124000200_create_trip_functions.sql`, which raise `TR404` (not found or another trip's record), `TR409` (stale revision or version) or `TR422` (invalid change). `pnpm test:db` covers same-trip foreign keys, access and those functions.

Browser code never queries tables directly: it calls `/api/...` routes, and server repositories map rows to DTOs.

## Conventions

- Copy lives in `messages/en/*.json`, never hard-coded in components.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/); a commit hook checks them.
- [AGENTS.md](AGENTS.md) and `docs/agent-rules/` describe the conventions for AI coding agents; `CLAUDE.md` and `.cursor/rules/` point to them.
