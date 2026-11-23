import path from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const rootDirectory = path.dirname(fileURLToPath(import.meta.url));

/**
 * Integration tests against the local Supabase stack. Run with
 * `pnpm test:int`, which supplies the local URL and key.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": path.join(rootDirectory, "src"),
    },
  },
  test: {
    environment: "node",
    fileParallelism: false,
    include: ["src/**/*.int.test.ts"],
    restoreMocks: true,
    testTimeout: 30_000,
  },
});
