import { describe, expect, it } from "vitest";

import { richTrip } from "../../fixtures/trip-test-utils";

import { offlinePagesFor } from "./offline-pages";

describe("offlinePagesFor", () => {
  it("saves the trip list, then every Travel guide, Settings (with Resources) and day of the trip", () => {
    const pages = offlinePagesFor(richTrip.id, richTrip);
    const base = `/trips/${richTrip.id}/travel`;

    expect(pages[0]).toBe("/");
    expect(pages).toContain(base);
    expect(pages).toContain(`${base}/todos`);
    expect(pages).toContain(`${base}/settings`);
    // Members' Resources live in Settings; its own page only forwards there.
    expect(pages).not.toContain(`${base}/resources`);
    expect(pages.filter((page) => page.startsWith(`${base}/days/`))).toHaveLength(richTrip.sections.length);
    expect(pages.some((page) => page.includes("/plan"))).toBe(false);
  });
});
