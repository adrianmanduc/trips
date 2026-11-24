# Testing guidance

- Tests use Vitest (`pnpm test`) and React Testing Library, colocated
  with the code as `*.test.ts(x)`. Do not add tooling that is not installed.
- Prefer deterministic tests for pure logic: calculations, validation,
  parsing, mapping and registry contracts.
- Use React Testing Library for meaningful DOM behavior, not for pure functions
  that can be tested without rendering.
- Keep external services behind application boundaries. Use small in-test
  fakes for repositories and clients; do not invent provider protocol mocks.
- Make loading, error, empty and success states explicit where a feature has
  those states.
- Test files that import server-only modules start with
  `vi.mock("server-only", () => ({}))`.
- Trips component tests share their set-up from
  `src/features/trips/fixtures/trip-test-utils.tsx`: the rich trip as a member
  and through a shareable link, `renderWithTrip` (messages and a query client,
  with the trip cached), `httpError` for API errors and `stubBrowserApis`.
  `vi.mock` calls stay in each test file. After a save, resolve the trip
  refetch (`getTrip`) once the view has rendered, or the save never settles.

## Database and integration tests

Both run against the local Supabase stack only (`pnpm db:start`), never the
hosted project.

- `pnpm test:db`: pgTAP files in `supabase/tests/database/`. Cover every
  migration: constraints, same-trip foreign keys, workspace isolation, grants
  (browser roles get nothing) and the database functions' error codes.
- `pnpm test:int`: `*.int.test.ts` files (Vitest, `vitest.int.config.ts`).
  They exercise the server use-cases against the real database, create their
  own user and workspace, clean up afterwards and refuse a non-local URL.
- `pnpm db:drift` must pass before committing a migration.
