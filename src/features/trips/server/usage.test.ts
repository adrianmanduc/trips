import { describe, expect, it, vi } from "vitest";

import {
  USAGE_LIMITS, createUsageMeter, mapLoadLimits, placeLookupLimits, refuseAllUsage
} from "./usage";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/logger", () => ({ Logger: { error: vi.fn(), warn: vi.fn() } }));

const workspaceId = "0a000000-0000-4000-8000-000000000000";
const limits = placeLookupLimits("place_locate", workspaceId);

/** A stand-in database client whose `usage_claim` answers as told. */
const client = (answer: () => Promise<{ data: unknown, error: unknown }>) => {
  const rpc = vi.fn(answer);

  return { client: { rpc } as unknown as Parameters<typeof createUsageMeter>[0], rpc };
};

describe("usage limits", () => {
  it("counts a place lookup for the workspace today and the project this month", () => {
    expect(limits).toEqual([
      { limit: USAGE_LIMITS.placeLocate.workspacePerDay, period: "day", scope: `workspace:${workspaceId}` },
      { limit: USAGE_LIMITS.placeLocate.projectPerMonth, period: "month", scope: "project" },
    ]);
  });

  it("never counts a share link's map against the members' allowance", () => {
    const link = mapLoadLimits({
      accessLevel: "full", kind: "link", linkId: "l1", tripId: "t", workspaceId,
    });
    const member = mapLoadLimits({
      kind: "member", role: "owner", userId: "u", workspaceId,
    });

    expect(link.map((entry) => entry.scope)).toEqual(["link:l1", "links", "project"]);
    expect(member.map((entry) => entry.scope)).toEqual([`workspace:${workspaceId}`, "project"]);
  });
});

describe("usage meter", () => {
  it("asks the database to count the use against every limit at once", async () => {
    const { client: database, rpc } = client(async () => ({ data: true, error: null }));

    expect(await createUsageMeter(database).claim("place_locate", limits, 3)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("usage_claim", {
      p_count: 3,
      p_kind: "place_locate",
      p_limits: [USAGE_LIMITS.placeLocate.workspacePerDay, USAGE_LIMITS.placeLocate.projectPerMonth],
      p_periods: ["day", "month"],
      p_scopes: [`workspace:${workspaceId}`, "project"],
    });
  });

  it("refuses when a cap is reached", async () => {
    expect(await createUsageMeter(client(async () => ({ data: false, error: null })).client).claim("map_load", limits)).toBe(false);
  });

  it("refuses, rather than letting a use through uncounted, when the count cannot be taken", async () => {
    const failing = client(async () => ({ data: null, error: { code: "PGRST202" } }));
    const throwing = client(async () => {
      throw new Error("database is down");
    });
    const odd = client(async () => ({ data: null, error: null }));

    expect(await createUsageMeter(failing.client).claim("map_load", limits)).toBe(false);
    expect(await createUsageMeter(throwing.client).claim("map_load", limits)).toBe(false);
    expect(await createUsageMeter(odd.client).claim("map_load", limits)).toBe(false);
  });

  it("has a meter that refuses everything, for a service given none", async () => {
    expect(await refuseAllUsage.claim("map_load", limits)).toBe(false);
  });
});
