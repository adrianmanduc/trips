# Project architecture guidance

- Treat `AGENTS.md` as the portable baseline.
- The project uses the Next.js App Router, `src/`, strict TypeScript, and the
  `@/*` alias. Do not introduce a Pages Router.
- Keep domain logic and external-service boundaries understandable and
  testable. Avoid hiding business behavior inside generic UI primitives.
- Browser code talks to the backend only through the application API
  (`/api/...`); it never queries Supabase tables directly. Database rows are
  mapped to DTOs in the server repository layer.
- Database changes go through `supabase/migrations/`, followed by
  `pnpm db:types`.

## Source layout

```text
src/app/                 Routes, route groups and metadata routes (thin files)
src/components/ui/       shadcn-derived primitives (application-owned code)
src/components/common/   Providers, error screen, shared app widgets
src/components/design-system/  Theme playground (development only, /dev/theme-playground)
src/components/layout/   Shared page chrome (member shell); feature controls come in as slots
src/features/<feature>/  Product features (see below)
src/lib/                 Infrastructure: api (route handler, rate limit), http, logger, storage
src/hooks/               Cross-feature hooks
src/i18n/ messages/en/   Message registry and copy
src/utils/               Small pure helpers (routes, brand, styles)
src/types/               Shared types
```

## Feature folders

Each feature owns its UI, data access and logic. A feature uses only the
folders it needs:

```text
src/features/<feature>/
  api/service.ts      Browser HTTP calls over browserHttpClient
  api/queries.ts      queryOptions factories (<feature>Queries) and query hooks
  api/mutations.ts    Mutation hooks, each with a mutationKey
  schema/             Zod contracts shared by browser and server (request bodies,
                      documents, change sets); no storage details
  domain/             Pure logic with colocated *.test.ts; no I/O, no server code
  server/             Server-only code, each file starting with `import "server-only"`:
    context.ts        Route context (viewer + service) and shared routeHandler options
    use-cases.ts      Every use-case; authorises the viewer first
    repository.ts     Database access: rows to DTOs
    errors.ts         Transport-neutral errors and their API mapping
    persistence/      Mapping between documents, snapshots and database operations
  fixtures/           Synthetic test data (never real trips)
  components/         Feature UI
  pages/<name>.tsx    Page components; src/app route files re-export them (or compose
                      another feature's part into them, e.g. Settings + share links)
  types.ts            Read models and DTOs shared by browser and server
```

- File names are kebab-case. Group hooks by kind in `queries.ts` and
  `mutations.ts` instead of one file per hook.
- `api/` is browser code only: it never imports `server/`, and server-only
  files (route contexts, repositories) never live in `api/`. Neither do `schema/`,
  `domain/`, `components/` or `types.ts`. Routes, pages and other server
  code import `server/`.
- A feature may import another feature only along a clear dependency (for
  example, `trips` uses `access`, `access` uses `auth` to resolve a viewer,
  and `account` uses `auth` to require a member). `access` never imports `trips`.
- Infrastructure (`src/lib`, `src/components`, `src/utils`, `src/hooks`)
  never imports from a feature; feature controls come in as props or slots.
- ESLint (`no-restricted-imports` in `eslint.config.mjs`) enforces the three
  rules above.
- Shared infrastructure belongs in `src/lib`, not in a feature.
- Route files in `src/app` stay thin: pages re-export a component from
  `features/<feature>/pages/`, and route handlers call feature services.
  Route params come from `routeHandler`'s `params` (`uuidParam(params,
  "tripId")`), never from the URL path by position.

## Tenancy

Workspaces are the tenant boundary. A member Viewer carries its
`workspaceId`; the trips repository is created for that workspace, and every
trip database function checks it, so another workspace's trip is "not found".
Workspace-level actions (list, create, import) use `authorizeMember`.

## Data loading

Client components read data only from React Query (`<feature>Queries`), never
from props, so the same component works however its data arrives. Each page
picks who loads it in `appConfig.dataLoading` (`src/config.ts`):

- `server` (default): the page prefetches inside `PrefetchBoundary`
  (`src/lib/react-query-server.tsx`) with the same query key and the server
  use-case, behind `<Suspense fallback={<…Skeleton />}>`. The data arrives with
  the HTML in one request; the skeleton shows while it streams.
- `client`: the page renders the component directly; it shows the same
  skeleton while the browser fetches `/api/...`.

Every page that loads data has a skeleton shaped like its content (no layout
shift) and an error state with a retry. To add a page: a query in
`api/queries.ts`, a view that handles pending, error and data, a skeleton, a
`dataLoading` entry, and the switch in the page (see `TripListPage`).

Exception: share-link viewer pages (WP10) render on the server only and never
hydrate trip data into the browser cache; they do not use this switch.

