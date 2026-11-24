import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup, fireEvent, render, screen, waitFor, within
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import commonMessages from "../../../../../../messages/en/common.json";
import countriesMessages from "../../../../../../messages/en/countries.json";
import tripsMessages from "../../../../../../messages/en/trips.json";
import { tripQueries } from "../../../api/queries";
import { projectShareable } from "../../../domain/project-trip";
import { RICH_TRIP_IDS as ids, richTripDocument } from "../../../fixtures/rich-trip";
import { tripDocumentSchema } from "../../../schema/trip-document";
import { TripShell } from "../../shell/trip-shell";

import { DayView } from "./day-view";

import type { TripReadModel } from "../../../types";

const mocks = vi.hoisted(() => ({
  getTrip: vi.fn(),
  pathname: "/trips/t/travel",
  setTodoStatus: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
vi.mock("../../../api/service", () => ({ getTrip: mocks.getTrip, listTrips: vi.fn(), setTodoStatus: mocks.setTodoStatus }));

const trip = tripDocumentSchema.parse(richTripDocument);
const tripId = trip.id;
const memberModel: TripReadModel = {
  audience: "member", revision: 1, today: { state: "undated" }, trip, versions: {},
};
const shareableModel: TripReadModel = {
  audience: "viewer", content: "shareable", today: { state: "undated" }, trip: projectShareable(trip),
};

function renderDay(sectionId: string, { layout = "travel", model = memberModel }: { layout?: "plan" | "travel", model?: TripReadModel } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(tripQueries.detail(tripId).queryKey, model);
  // Refetches after a tick stay pending, so the test sees the cache the tick wrote.
  mocks.getTrip.mockImplementation(() => new Promise(() => undefined));
  mocks.pathname = `/trips/${tripId}/${layout}/days/${sectionId}`;

  render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider
        locale="en"
        messages={{ common: commonMessages, countries: countriesMessages, trips: tripsMessages }}
        timeZone="UTC"
      >
        <TripShell layout={layout} tripId={tripId}><DayView sectionId={sectionId} /></TripShell>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  return within(screen.queryByRole("article") ?? document.body);
}

// Browser APIs jsdom lacks, used when a quick link scrolls to a section.
window.matchMedia = vi.fn(() => ({ matches: false })) as unknown as typeof window.matchMedia;
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const sectionTitles = (day: ReturnType<typeof renderDay>) =>
  day.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

describe("DayView", () => {
  it("shows a full day: introduction, then the timeline first and every other section", () => {
    const day = renderDay(ids.day1, { layout: "plan" });

    expect(day.getByRole("heading", { level: 1, name: "Arrival and drive" })).not.toBeNull();
    expect(sectionTitles(day)).toEqual([
      "Timeline", "Hotel", "Getting around", "Bookings", "To-dos", "Notes & tips", "Optional ideas", "Plan B", "Walks & trails", "Weather",
    ]);
    // The rhythm strip, and the night's hotel linking to its card on the Hotels page.
    expect(day.getByText("Busy")).not.toBeNull();
    expect(day.getByRole("link", { name: "Hotel · Lakeside Lodge" }).getAttribute("href"))
      .toBe(`/trips/${tripId}/plan/accommodations#hotel-${ids.lodge}`);
    expect(day.getByText("Lakeside Lodge")).not.toBeNull();
    expect(day.getByText("14:00–18:00")).not.toBeNull();
    expect(day.getByText("3 options")).not.toBeNull();
    // A note attached to an item sits with that item.
    expect(day.getByText("Blue Door closes at 15:00")).not.toBeNull();
    expect(day.getByText("Sunny, 22°C")).not.toBeNull();
  });

  it("leaves out empty sections, and shows the rental car's drop-off on its day", () => {
    const day = renderDay(ids.day3, { layout: "plan" });

    expect(sectionTitles(day)).toEqual(["Timeline", "Hotel"]);
    expect(day.getByRole("heading", { level: 3, name: "Drop off Compact SUV or similar · Lakes Car Hire" })).not.toBeNull();
    expect(day.getByText("10:00")).not.toBeNull();
  });

  it("has nothing to drive or park on a trip without a rental car", () => {
    const day = renderDay(ids.day1, { layout: "plan", model: { ...memberModel, trip: { ...trip, rentsCar: false } } });

    expect(sectionTitles(day)).not.toContain("Getting around");
    expect(day.queryByRole("link", { name: "Driving plan" })).toBeNull();
    expect(day.queryByText(/Pick up/)).toBeNull();
  });

  it("links to the days either side", () => {
    const day = renderDay(ids.day2);

    expect(day.getByRole("link", { name: /Previous day: Arrival and drive/ }).getAttribute("href"))
      .toBe(`/trips/${tripId}/travel/days/${ids.day1}`);
    expect(day.getByRole("link", { name: /Next day: Hills/ }).getAttribute("href"))
      .toBe(`/trips/${tripId}/travel/days/${ids.day3}`);
  });

  it("opens the timeline and to-dos in Travel and folds the rest", () => {
    const day = renderDay(ids.day1, { layout: "travel" });
    const expanded = (name: string) => day.getByRole("button", { name: new RegExp(`^${name}`) }).getAttribute("aria-expanded");

    expect(expanded("Timeline")).toBe("true");
    expect(expanded("To-dos")).toBe("true");
    expect(expanded("Hotel")).toBe("false");
    expect(expanded("Bookings")).toBe("false");
    expect(expanded("Weather")).toBe("false");
  });

  it("opens every section in Plan", () => {
    const day = renderDay(ids.day1, { layout: "plan" });

    expect(day.queryAllByRole("button", { expanded: false })).toHaveLength(0);
    expect(day.getAllByRole("button", { expanded: true })).toHaveLength(10);
  });

  it("links to every section from the day bar, opening a folded one", async () => {
    const day = renderDay(ids.day1, { layout: "travel" });
    const quickLinks = within(day.getByRole("navigation", { name: "Sections of this day" }));

    expect(quickLinks.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Timeline", "Hotel", "Getting around", "Bookings", "To-dos", "Notes & tips", "Optional ideas", "Plan B", "Walks & trails", "Weather",
    ]);

    fireEvent.click(quickLinks.getByRole("link", { name: "Hotel" }));

    await waitFor(() => expect(day.getByRole("button", { name: /^Hotel/ }).getAttribute("aria-expanded")).toBe("true"));
  });

  it("shows private content to members", () => {
    const day = renderDay(ids.day1, { layout: "plan" });

    expect(day.getByText("SENTINEL-BOOKING-DETAIL")).not.toBeNull();
    expect(day.getByText("SENTINEL-PRIVATE-NOTE")).not.toBeNull();
    expect(day.getByRole("link", { name: "Reservation" })).not.toBeNull();
  });

  it("shows a shareable viewer no private content and no tick boxes", () => {
    const day = renderDay(ids.day1, { layout: "plan", model: shareableModel });

    expect(screen.getByRole("article").textContent).not.toContain("SENTINEL");
    expect(day.queryByRole("link", { name: "Reservation" })).toBeNull();
    expect(day.queryByRole("checkbox")).toBeNull();
  });

  it("ticks a task at once and keeps it when the server agrees", async () => {
    mocks.setTodoStatus.mockResolvedValueOnce({ completedAt: "2030-03-01T08:00:00Z", id: ids.dayTodo, status: "done", version: 2 });
    const day = renderDay(ids.day1);
    const box = day.getByRole("checkbox", { name: "Confirm the boat time" });

    fireEvent.click(box);

    await waitFor(() => expect(box.getAttribute("aria-checked")).toBe("true"));
    await waitFor(() => expect(mocks.setTodoStatus).toHaveBeenCalledWith(tripId, ids.dayTodo, "done"));
    expect(box.getAttribute("aria-checked")).toBe("true");
  });

  it("puts a task back when ticking fails", async () => {
    mocks.setTodoStatus.mockRejectedValueOnce(new Error("offline"));
    const day = renderDay(ids.day1);
    const box = day.getByRole("checkbox", { name: "Confirm the boat time" });

    fireEvent.click(box);

    await waitFor(() => expect(box.getAttribute("aria-checked")).toBe("false"));
  });

  it("says when the day is not in the trip", () => {
    renderDay("10000000-0000-4000-8000-999999999999");

    expect(screen.getByRole("heading", { name: "This day isn't in the trip" })).not.toBeNull();
  });
});
