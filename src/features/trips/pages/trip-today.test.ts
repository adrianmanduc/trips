import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { redirectToToday } from "./trip-today";

const mocks = vi.hoisted(() => ({
  getToday: vi.fn(),
  redirect: vi.fn((target: string) => {
    throw new Error(`REDIRECT ${target}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("../server/context", () => ({
  createTripsContext: async () => ({ service: { getToday: mocks.getToday }, viewer: { kind: "member" } }),
}));

const tripId = "10000000-0000-4000-8000-000000000000";
const dayId = "10000000-0000-4000-8000-000000000003";

afterEach(() => {
  vi.clearAllMocks();
});

describe("redirectToToday", () => {
  it("opens today's day while the trip is in progress", async () => {
    mocks.getToday.mockResolvedValueOnce({ section: { id: dayId }, today: { state: "during" } });

    await expect(redirectToToday(tripId)).rejects.toThrow(`REDIRECT /trips/${tripId}/travel/days/${dayId}`);
  });

  it("opens the summary outside the trip", async () => {
    mocks.getToday.mockResolvedValueOnce({ section: null, today: { state: "before" } });

    await expect(redirectToToday(tripId)).rejects.toThrow(new RegExp(`^REDIRECT /trips/${tripId}/travel$`));
  });

  it("falls back to the summary when the trip can't be read, leaving the outcome to the layout", async () => {
    mocks.getToday.mockRejectedValueOnce(new Error("not found"));

    await expect(redirectToToday(tripId)).rejects.toThrow(new RegExp(`^REDIRECT /trips/${tripId}/travel$`));
  });
});
