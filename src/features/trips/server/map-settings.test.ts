import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { getMapAccess, getMapSettings } from "./map-settings";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
});

const page = { accessPath: "/api/trips/t/map/access", onDemand: true };

describe("getMapAccess", () => {
  it("returns the Google key and Map ID when both are set", () => {
    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "test-key");
    vi.stubEnv("GOOGLE_MAP_ID", "test-map");

    expect(getMapAccess()).toEqual({ google: { apiKey: "test-key", mapId: "test-map" }, provider: "google" });
  });

  it("switches maps off when either is missing", () => {
    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "test-key");
    vi.stubEnv("GOOGLE_MAP_ID", "");

    expect(getMapAccess()).toBeNull();
    expect(getMapSettings(page)).toBeNull();

    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "");
    vi.stubEnv("GOOGLE_MAP_ID", "test-map");

    expect(getMapAccess()).toBeNull();
    expect(getMapSettings(page)).toBeNull();
  });
});

describe("getMapSettings", () => {
  it("tells a page where to ask for the map, and never holds a key", () => {
    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "test-key");
    vi.stubEnv("GOOGLE_MAP_ID", "test-map");
    vi.stubEnv("GOOGLE_MAPS_PLACES_SERVER_KEY", "");

    expect(getMapSettings(page)).toEqual({ ...page, lookups: false, provider: "google" });

    // Only whether lookups are set up reaches the browser.
    vi.stubEnv("GOOGLE_MAPS_PLACES_SERVER_KEY", "server-key");

    expect(getMapSettings({ ...page, onDemand: false })).toEqual({ ...page, lookups: true, onDemand: false, provider: "google" });
    expect(JSON.stringify(getMapSettings(page))).not.toMatch(/server-key|test-key|test-map/);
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

  it("keeps the lookup key in the one server-only file that calls Google", () => {
    expect(mentioning(/GOOGLE_MAPS_PLACES_SERVER_KEY/)).toEqual(["src/features/trips/server/places-lookup.ts"]);
  });

  it("calls Google's Places API from that one file only", () => {
    expect(mentioning(/places\.googleapis\.com/)).toEqual(["src/features/trips/server/places-lookup.ts"]);
  });

  it("gives place lookups to the members' web context only, never to a share link's service", () => {
    // `use-cases.ts` holds the keyless default; `context.ts` makes the real one, inside `createTripsContext`.
    expect(mentioning(/createPlacesLookup\(/).sort()).toEqual([
      "src/features/trips/server/context.ts",
      "src/features/trips/server/places-lookup.ts",
      "src/features/trips/server/use-cases.ts",
    ]);

    const context = readFileSync(path.join(process.cwd(), "src/features/trips/server/context.ts"), "utf8");
    const shareService = context.slice(context.indexOf("export function createTripServiceFor"));

    expect(context.match(/createPlacesLookup\(/g)).toHaveLength(1);
    expect(shareService).not.toMatch(/places/i);
  });

  it("is never a NEXT_PUBLIC_ variable, which the build would copy into script files", () => {
    expect(mentioning(/NEXT_PUBLIC_GOOGLE/)).toEqual([]);
  });

  it("is handed out only through the trip service's openMap, which checks access and counts the load", () => {
    // The key's reader is wired into the service in one place, and no page or layout calls it.
    expect(mentioning(/getMapAccess\b/).sort()).toEqual([
      "src/features/trips/server/context.ts",
      "src/features/trips/server/map-settings.ts",
    ]);
    expect(mentioning(/\bmapAccess\(\)/)).toEqual(["src/features/trips/server/use-cases.ts"]);
  });

  it("reaches a browser by two routes only: a member's and a share link's", () => {
    expect(mentioning(/\.openMap\(/).sort()).toEqual([
      "src/app/(trips)/api/trips/[tripId]/map/access/route.ts",
      "src/features/share/server/map.ts",
    ]);
  });
});
