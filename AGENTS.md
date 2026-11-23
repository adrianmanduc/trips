# Trip Planner agent instructions

Build day-by-day itineraries, track bookings and keep every trip detail in one place.

Next.js may insert a "This is NOT the Next.js you know" block at the top of
this file when `next dev` runs. Keep it: it points agents at the
version-matched docs in `node_modules/next/dist/docs/`.

## Read selectively

Do not load every document for every prompt:

1. Read only the source material the task needs. Product and architecture
   specs live in `docs/` as the project grows.
2. For code matching a Cursor rule, read the matching guidance under
   `docs/agent-rules/`. Skip unrelated rule documents.

For documentation-only or configuration-only prompts, read only the files that
the change directly affects.

## Working rules

- Use the Next.js App Router with strict TypeScript and the `@/*` alias.
- Follow the feature-folder layout in `docs/agent-rules/project-architecture.md`.
- Do only what the prompt asks; do not continue into follow-up work unless
  explicitly asked.
- Make small, reviewable diffs. Do not perform unrelated refactors.
- Do not add dependencies unless the prompt requires them.
- Keep docs in sync: update the relevant doc in the same change when behavior,
  routes or architecture change.
- Keep application-owned user-facing copy in `messages/`. User-generated
  content is data and is not translated.
- Run the checks the repository supports (`pnpm lint`,
  `pnpm lint:styles`, `pnpm typecheck`, `pnpm test`). Never
  add placeholder scripts for tools that are not installed.
- At completion, summarize changed files and checks, then stop.

## Copy and internationalization

- New application-owned user-facing copy goes into `messages/en/*.json`
  rather than being hard-coded in JSX/TSX. Each file is one namespace,
  registered in `src/i18n/messages.ts`.
- Use `getText` (`@/i18n/get-text`, an alias of next-intl's
  `getTranslations`) in async server code and `useText` (`@/hooks/use-text`,
  an alias of `useTranslations`) in components.
- Use the locale-aware `next-intl` formatting helpers for application dates,
  times and numbers.
- To add a locale: add it to `src/i18n/config.ts`, add its message files,
  choose the request or user-preference source without changing URLs by
  default, review date and number formats and localized metadata, then add a
  locale switcher only when a second locale ships.
- Stable internal identifiers and raw external error or debug details are not
  translated.

## Database

- Schema changes are SQL migrations in `supabase/migrations/`, applied with
  `pnpm db:migrate` and followed by `pnpm db:types` to regenerate
  `src/types/database.ts`. A new migration's timestamp is later than every
  existing one and not in the future. Never edit a migration that has been
  applied to the hosted project; add a new one.
- The `db:*` scripts target the database named by `SUPABASE_TARGET` in
  `.env.local`: `local` (the Docker stack, the default) or `remote` (the
  linked hosted project; `db:migrate` needs `--yes-remote`). Never run
  destructive commands against the remote target.
- Workspaces are the tenant boundary. Every trip belongs to one; every trip
  database function takes `p_workspace_id`, and the trips repository is
  created per workspace. Never query trips without that scope.
- Browser code never queries Supabase tables directly. It calls the
  application API (`/api/...`); server repositories map rows to DTOs.
- Database changes come with pgTAP tests in `supabase/tests/database/`, run with
  `pnpm test:db` against the local stack. `pnpm db:drift` must pass before a
  commit that touches migrations. Trip service behaviour against the real
  database is covered by `*.int.test.ts` files, run with `pnpm test:int`.
- Trip access goes through `src/features/access/` (Viewer → permissions →
  `authorize`) and the trip projection in `src/features/trips/domain/`.
  Every trip use-case in `src/features/trips/server/use-cases.ts` takes a
  Viewer and authorises it first; route handlers stay thin and call only the
  service. Server-only code lives in a feature's `server/` folder; `api/` is
  browser code. ESLint enforces these import boundaries.

## Git commits

- Commit messages use Conventional Commits. A commitlint hook rejects others.

## Cursor and MCP policy

- `AGENTS.md` is the portable repository guidance; `.cursor/rules/*.mdc` are
  small Cursor entry points. Detailed rule guidance lives in
  `docs/agent-rules/`.
- MCPs are developer tools, not runtime dependencies. MCP configuration must
  use environment interpolation for secrets, never commit tokens or keys,
  prefer project-scoped or read-only access, and require manual approval for
  destructive actions. Never connect production data to an autonomous coding
  workflow.
