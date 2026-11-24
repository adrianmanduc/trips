/**
 * Runs Supabase CLI commands against the database SUPABASE_TARGET points at:
 *
 *   local   the Docker stack started with `pnpm db:start` (default)
 *   remote  the hosted project linked with `pnpm db:link`
 *
 * SUPABASE_TARGET is read from the environment, then .env.local, then .env.
 *
 * Usage: node scripts/supabase.mjs <types|migrate|reset|test|test-int|drift|dev> [--yes-remote]
 *
 * `migrate` on the remote target also needs `--yes-remote`, so the hosted
 * database never changes by accident.
 * `test` runs the pgTAP tests in supabase/tests against the local stack only.
 * `test-int` runs the *.int.test.ts integration tests against the local stack only.
 * `drift` regenerates the types from the local stack (the migrations as
 * written) and fails if they differ from the committed file.
 */
import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

const DEFAULT_TARGET = "local";
const TYPES_FILE = "src/types/database.ts";

// Earlier files win: loadEnvFile never overrides a variable that is already set.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

const command = process.argv[2];
const confirmedRemote = process.argv.includes("--yes-remote");
// Drift is about the migrations in this repository, so it always reads the local stack.
const target = command === "drift"
  ? "local"
  : (process.env.SUPABASE_TARGET || DEFAULT_TARGET).trim().toLowerCase();

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

function info(message) {
  process.stdout.write(`${message}\n`);
}

/**
 * Runs a fixed command line. A shell is needed so Windows finds the
 * `supabase.cmd` and `eslint.cmd` shims; never pass user input here.
 */
function run(commandLine, { capture = false, env } = {}) {
  const result = spawnSync(commandLine, {
    encoding: "utf8",
    env: env ? { ...process.env, ...env } : process.env,
    maxBuffer: 64 * 1024 * 1024,
    shell: true,
    stdio: capture ? ["inherit", "pipe", "inherit"] : "inherit",
  });

  if (result.status !== 0) {
    fail(`${commandLine} failed.`);
  }

  return result.stdout ?? "";
}

if (target !== "local" && target !== "remote") {
  fail(`SUPABASE_TARGET must be "local" or "remote", got "${target}".`);
}

if (target === "remote" && !existsSync("supabase/.temp/project-ref")) {
  fail("No linked Supabase project. Run `pnpm db:link` first, or set SUPABASE_TARGET=local.");
}

const scope = target === "local" ? "--local" : "--linked";

info(`Supabase target: ${target}`);

function writeTypes() {
  const types = run(`supabase gen types typescript ${scope} --schema public`, { capture: true });
  writeFileSync(TYPES_FILE, types);
  // The CLI output is not formatted for this project's lint rules.
  run(`eslint --fix ${TYPES_FILE}`);
  info(`Wrote ${TYPES_FILE}.`);
}

switch (command) {
  case "types": {
    writeTypes();
    break;
  }

  case "drift": {
    writeTypes();
    run(`git diff --exit-code -- ${TYPES_FILE}`);
    info("Generated types match the migrations.");
    break;
  }

  case "migrate": {
    if (target === "remote" && !confirmedRemote) {
      fail("Refusing to change the hosted database without confirmation. "
        + "Run `pnpm db:migrate --yes-remote` to apply pending migrations to it.");
    }

    run(target === "local" ? "supabase migration up --local" : "supabase db push --linked");
    break;
  }

  case "reset": {
    if (target === "remote") {
      fail("Refusing to reset the hosted database: it deletes all of its data. "
        + "Run `supabase db reset --linked` yourself if you really mean it.");
    }

    run("supabase db reset --local");
    break;
  }

  case "test": {
    if (target === "remote") {
      fail("Database tests write fixture data and run against the local stack only. "
        + "Set SUPABASE_TARGET=local and run `pnpm db:start`.");
    }

    run("supabase test db");
    break;
  }

  case "test-int": {
    if (target === "remote") {
      fail("Integration tests create and delete trips and run against the local stack only. "
        + "Set SUPABASE_TARGET=local and run `pnpm db:start`.");
    }

    // The local stack's URL and key are read at run time and handed to the
    // test process only; they are never printed or written to disk.
    const output = run("supabase status -o json", { capture: true });
    const status = JSON.parse(output.slice(output.indexOf("{")));
    const secret = status.SECRET_KEY || status.SERVICE_ROLE_KEY;

    if (!status.API_URL || !secret) {
      fail("Could not read the local Supabase URL and key. Is `pnpm db:start` running?");
    }

    run("vitest run --config vitest.int.config.ts", {
      env: { TRIPS_INT_SUPABASE_SECRET_KEY: secret, TRIPS_INT_SUPABASE_URL: status.API_URL },
    });
    break;
  }

  case "dev": {
    // A second dev server on the local stack, for the dev sign-in
    // (/api/dev/sign-in). Its URL and keys are read at run time and handed to
    // that process only; never printed or written to disk. It builds into
    // .next-local so it can run beside `pnpm dev`.
    const output = run("supabase status -o json", { capture: true });
    const status = JSON.parse(output.slice(output.indexOf("{")));
    const secret = status.SECRET_KEY || status.SERVICE_ROLE_KEY;
    const publishable = status.PUBLISHABLE_KEY || status.ANON_KEY;

    if (!status.API_URL || !secret || !publishable) {
      fail("Could not read the local Supabase URL and keys. Is `pnpm db:start` running?");
    }

    info("Local stack dev server: http://localhost:3091 (sign in at /api/dev/sign-in)");
    run("next dev --port 3091", {
      env: {
        NEXT_DIST_DIR: ".next-local",
        NEXT_PUBLIC_SITE_URL: "http://localhost:3091",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable,
        NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
        SUPABASE_SECRET_KEY: secret,
      },
    });
    break;
  }

  default:
    fail(`Unknown command "${command ?? ""}". Use types, migrate, reset, test, test-int, drift or dev.`);
}
