import { cleanup, screen } from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { TripProvider } from "@/features/trips/components/shell/trip-context";
import { describeTripDays } from "@/features/trips/domain/trip-days";
import {
  memberModel, renderWithTrip, richTrip, shareableModel
} from "@/features/trips/fixtures/trip-test-utils";

import { TripPreview } from "./trip-preview";

import type { TripReadModel } from "@/features/trips/types";

vi.mock("next/navigation", () => ({ usePathname: () => `/trips/${richTrip.id}/plan/preview/full`, useRouter: () => ({ push: vi.fn() }) }));

/** The planner's own trip frame around the preview, as the Plan layout provides it. */
function renderPreview(level: "full" | "highlights", model: TripReadModel) {
  renderWithTrip(
    <TripProvider value={{ days: describeTripDays(richTrip, memberModel.today), layout: "plan", model: memberModel, tripId: richTrip.id }}>
      <TripPreview level={level} model={model} />
    </TripProvider>,
  );

  return document.body.textContent ?? "";
}

afterEach(cleanup);

describe("TripPreview", () => {
  it("shows a Highlights viewer's Summary with no private detail at all", () => {
    const text = renderPreview("highlights", shareableModel);

    expect(screen.getByText("Preview: Highlights.")).not.toBeNull();
    expect(text).not.toContain("SENTINEL");
  });

  it("shows a Full trip viewer's Summary with the trip-wide private details", () => {
    const full: TripReadModel = { audience: "viewer", content: "complete", today: memberModel.today, trip: richTrip };
    const text = renderPreview("full", full);

    expect(screen.getByText("Preview: Full trip.")).not.toBeNull();
    expect(text).toContain("SENTINEL-PASSPORT");
    // Viewers never get edit controls, even in a planner's frame.
    expect(screen.queryByRole("button", { name: /Edit/ })).toBeNull();
  });
});
