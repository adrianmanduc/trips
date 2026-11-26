import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { getMapSettings } from "./map-settings";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getMapSettings", () => {
  it("returns the Google settings when both the key and the Map ID are set", () => {
    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "test-key");
    vi.stubEnv("GOOGLE_MAP_ID", "test-map");

    expect(getMapSettings()).toEqual({ google: { apiKey: "test-key", mapId: "test-map" }, provider: "google" });
  });

  it("switches maps off when either is missing", () => {
    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "test-key");
    vi.stubEnv("GOOGLE_MAP_ID", "");

    expect(getMapSettings()).toBeNull();

    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "");
    vi.stubEnv("GOOGLE_MAP_ID", "test-map");

    expect(getMapSettings()).toBeNull();
  });
});

/** Every source file under `directory`, as paths relative to the project. */
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);

    return entry.isDirectory() ? sourceFiles(file) : /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

describe("the map key stays out of the public build", () => {
  const files = sourceFiles(path.join(process.cwd(), "src")).filter((file) => !file.endsWith(".test.ts") && !file.endsWith(".test.tsx"));
  const mentioning = (pattern: RegExp) => files
    .filter((file) => pattern.test(readFileSync(file, "utf8")))
    .map((file) => path.relative(process.cwd(), file).replaceAll("\\", "/"));

  it("is read from the environment in one server-only file", () => {
    expect(mentioning(/GOOGLE_MAPS_BROWSER_KEY|GOOGLE_MAP_ID/)).toEqual(["src/features/trips/server/map-settings.ts"]);
  });

  it("is never a NEXT_PUBLIC_ variable, which the build would copy into script files", () => {
    expect(mentioning(/NEXT_PUBLIC_GOOGLE/)).toEqual([]);
  });

  it("is handed out only by the two trip layouts, which check access first", () => {
    expect(mentioning(/getMapSettings\(/).sort()).toEqual([
      "src/features/share/pages/share-trip-layout.tsx",
      "src/features/trips/pages/trip-layout.tsx",
      "src/features/trips/server/map-settings.ts",
    ]);
  });
});
