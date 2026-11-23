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
