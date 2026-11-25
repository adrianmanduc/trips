import { cleanup, fireEvent, screen } from "@testing-library/react";
import {
  afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

import { describeDayDetail } from "../../../domain/day-detail";
import { RICH_TRIP_IDS as ids } from "../../../fixtures/rich-trip";
import { memberModel, renderWithTrip, richTrip } from "../../../fixtures/trip-test-utils";
import { TripProvider } from "../../shell/trip-context";

import { DayTimelineSection } from "./day-timeline-section";

import type { TripLayout } from "../../shell/use-trip-page";

vi.mock("next/navigation", () => ({ usePathname: () => `/trips/${richTrip.id}/travel/days/${ids.day1}`, useRouter: () => ({ push: vi.fn() }) }));

function renderDay(sectionId: string, layout: TripLayout = "travel") {
  const detail = describeDayDetail(richTrip, sectionId);

  renderWithTrip(
    <TripProvider layout={layout} model={memberModel} tripId={richTrip.id}>
      {detail && <DayTimelineSection detail={detail} />}
    </TripProvider>,
  );
}

const entry = (title: string) => screen.getByRole("heading", { level: 3, name: title }).closest("li") as HTMLElement;

const scrollIntoView = vi.fn();

beforeEach(() => {
  // 12:45 on 1 March 2030 in Auckland (NZDT, +13): day 1, lunch (~12:30) is under way and the flight lands at 13:20.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2030-02-28T23:45:00Z"));
  Element.prototype.scrollIntoView = scrollIntoView;
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  scrollIntoView.mockReset();
});

describe("Now and Next on the day's timeline", () => {
  it("marks what is on now and next today, and jumps to it", () => {
    renderDay(ids.day1);

    const lunch = entry("Lunch");
    const flight = entry("Flight to the coast");

    expect(lunch.textContent).toContain("Now");
    expect(lunch.getAttribute("aria-current")).toBe("time");
    expect(flight.textContent).toContain("Next");
    expect(flight.textContent).not.toContain("Now");

    fireEvent.click(screen.getByRole("button", { name: "Jump to now" }));

    // Reduced motion: no smooth scrolling.
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "center" });
    expect(document.activeElement).toBe(lunch);
  });

  it("offers Jump to next when nothing is under way", () => {
    // 08:00 in Auckland: nothing has started yet.
    vi.setSystemTime(new Date("2030-02-28T19:00:00Z"));
    renderDay(ids.day1);

    expect(screen.queryByText("Now")).toBeNull();
    expect(screen.getByRole("button", { name: "Jump to next" })).toBeTruthy();
  });

  it("marks nothing on another day", () => {
    renderDay(ids.day2);

    expect(screen.queryByText("Now")).toBeNull();
    expect(screen.queryByRole("button", { name: /Jump to/ })).toBeNull();
  });

  it("marks nothing in the Plan layout", () => {
    renderDay(ids.day1, "plan");

    expect(screen.queryByText("Now")).toBeNull();
    expect(screen.queryByText("Next")).toBeNull();
    expect(screen.queryByRole("button", { name: /Jump to/ })).toBeNull();
  });
});
