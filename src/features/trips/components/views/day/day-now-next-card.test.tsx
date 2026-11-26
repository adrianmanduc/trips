import {
  cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import {
  afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

import { RICH_TRIP_IDS as ids } from "../../../fixtures/rich-trip";
import {
  memberModel, renderWithTrip, richTrip, shareableModel, stubBrowserApis
} from "../../../fixtures/trip-test-utils";
import { TripShell } from "../../shell/trip-shell";

import { DayView } from "./day-view";

import type { TripReadModel } from "../../../types";

const mocks = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn() }) }));

function renderDay(sectionId: string, { layout = "travel", model = memberModel }: { layout?: "plan" | "travel", model?: TripReadModel } = {}) {
  mocks.pathname = `/trips/${richTrip.id}/${layout}/days/${sectionId}`;
  renderWithTrip(<TripShell layout={layout} tripId={richTrip.id}><DayView sectionId={sectionId} /></TripShell>, { model });
}

const card = () => screen.queryByRole("region", { name: "Now and next" });

beforeEach(() => {
  stubBrowserApis();
  // 12:45 on 1 March 2030 in Auckland (NZDT, +13): day 1, lunch (~12:30) is under way and the flight lands at 13:20.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2030-02-28T23:45:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Now and next card", () => {
  it("leads today's day with what is on now and next", () => {
    renderDay(ids.day1);

    const region = card() as HTMLElement;
    const [now, next] = within(region).getAllByRole("listitem");

    expect(now.textContent).toContain("Now");
    expect(within(now).getByRole("button", { name: "Lunch" })).toBeTruthy();
    expect(next.textContent).toContain("Next");
    expect(within(next).getByRole("button", { name: "Flight to the coast" })).toBeTruthy();
    // Before the day's intro and sections.
    expect(region.compareDocumentPosition(screen.getByRole("heading", { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("jumps to the entry on the timeline, opening it when folded", async () => {
    renderDay(ids.day1);

    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    fireEvent.click(within(card() as HTMLElement).getByRole("button", { name: "Lunch" }));

    await waitFor(() => expect(document.activeElement?.getAttribute("aria-current")).toBe("time"));
    expect(document.activeElement?.textContent).toContain("Lunch");
  });

  it("shows to share-link viewers too", () => {
    renderDay(ids.day1, { model: shareableModel });

    expect(card()).toBeTruthy();
  });

  it("is absent on another day and in Plan", () => {
    renderDay(ids.day2);
    expect(card()).toBeNull();
    cleanup();

    renderDay(ids.day1, { layout: "plan" });
    expect(card()).toBeNull();
  });
});
