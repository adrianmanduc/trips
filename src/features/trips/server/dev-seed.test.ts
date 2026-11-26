import { describe, expect, it, vi } from "vitest";

import { devSeedDocuments } from "./dev-seed";

vi.mock("server-only", () => ({}));
vi.mock("./repository", () => ({ createTripsRepository: vi.fn() }));
vi.mock("./use-cases", () => ({ createTripService: vi.fn() }));

type Doc = { title: string, sections: { date?: string }[], places?: { coordinates?: unknown }[] };

const parse = (texts: string[]) => texts.map((text) => JSON.parse(text) as Doc);

describe("devSeedDocuments", () => {
  it("seeds the synthetic trip, plus a copy whose second day is today, without a local file", () => {
    const [planned, now] = parse(devSeedDocuments(null, "2026-11-24"));

    expect(planned.title).toBe("Coast and Lakes");
    // Pinned, so the Map page has something to draw.
    expect(planned.places?.every((place) => place.coordinates)).toBe(true);
    expect(now.title).toBe("Coast and Lakes, in progress");
    expect(now.sections.filter((section) => section.date).map((section) => section.date)[1]).toBe("2026-11-24");
  });

  it("uses the local trip file when there is one, with its fifth day as today", () => {
    const local = JSON.stringify({
      sections: ["2027-01-24", "2027-01-25", "2027-01-26", "2027-01-27", "2027-01-28"].map((date) => ({ date })),
      title: "New Zealand",
    });
    const [planned, now, sample] = parse(devSeedDocuments(local, "2026-11-24"));

    expect(planned.sections[0].date).toBe("2027-01-24");
    expect(now.title).toBe("New Zealand, in progress");
    expect(now.sections[4].date).toBe("2026-11-24");
    // The pinned synthetic trip comes along, as a trip with something on the map.
    expect(sample.title).toBe("Coast and Lakes");
    expect(sample.places?.every((place) => place.coordinates)).toBe(true);
  });
});
