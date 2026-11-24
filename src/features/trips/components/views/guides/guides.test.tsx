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
import { SettingsView } from "../../edit/settings-view";
import { TripShell } from "../../shell/trip-shell";

import { DrivingView } from "./driving-view";
import { HotelsView } from "./hotels-view";
import { ItineraryView } from "./itinerary-view";
import { ResourcesView } from "./resources-view";
import { RestaurantsView } from "./restaurants-view";
import { TodosView } from "./todos-view";

import type { TripReadModel } from "../../../types";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  applyTripChanges: vi.fn(), getTrip: vi.fn(), pathname: "/trips/t/plan", setTodoStatus: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../../api/service", () => ({
  applyTripChanges: mocks.applyTripChanges, getTrip: mocks.getTrip, listTrips: vi.fn(), setTodoStatus: mocks.setTodoStatus,
}));

const trip = tripDocumentSchema.parse(richTripDocument);
const tripId = trip.id;
const memberModel: TripReadModel = {
  audience: "member", revision: 1, today: { state: "undated" }, trip, versions: {},
};
const shareableModel: TripReadModel = {
  audience: "viewer", content: "shareable", today: { state: "undated" }, trip: projectShareable(trip),
};

window.matchMedia = vi.fn(() => ({ addEventListener: vi.fn(), matches: false, removeEventListener: vi.fn() })) as unknown as typeof window.matchMedia;
Element.prototype.scrollIntoView = vi.fn();

function renderGuide(ui: ReactNode, { layout = "plan", model = memberModel, page }: { page: string, layout?: "plan" | "travel", model?: TripReadModel }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(tripQueries.detail(tripId).queryKey, model);
  mocks.getTrip.mockImplementation(() => new Promise(() => undefined));
  mocks.pathname = `/trips/${tripId}/${layout}/${page}`;

  render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider
        locale="en"
        messages={{ common: commonMessages, countries: countriesMessages, trips: tripsMessages }}
        timeZone="UTC"
      >
        <TripShell layout={layout} tripId={tripId}>{ui}</TripShell>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );

  return within(screen.getByRole("article"));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ItineraryView", () => {
  it("lists every day, open in Plan, with its timeline and a link to the day", () => {
    const guide = renderGuide(<ItineraryView />, { page: "itinerary" });

    expect(guide.getByRole("heading", { level: 1, name: "Itinerary" })).not.toBeNull();
    expect(guide.getAllByRole("button", { expanded: true }).length).toBe(trip.sections.length);
    expect(guide.getByText("Flight to the coast")).not.toBeNull();
    expect(guide.getByRole("link", { name: "Open Arrival and drive" }).getAttribute("href"))
      .toBe(`/trips/${tripId}/plan/days/${ids.day1}`);
  });

  it("folds every day in Travel outside the trip", () => {
    const guide = renderGuide(<ItineraryView />, { layout: "travel", page: "itinerary" });

    expect(guide.queryAllByRole("button", { expanded: true })).toHaveLength(0);
  });
});

describe("HotelsView", () => {
  it("shows each hotel's card, its nights and the days spent there", () => {
    const guide = renderGuide(<HotelsView />, { page: "accommodations" });
    const card = within(guide.getByRole("region", { name: "Lakeside Lodge" }));

    expect(card.getByText(/3 nights/)).not.toBeNull();
    expect(card.getByText("14:00–18:00")).not.toBeNull();
    expect(card.getByRole("link", { name: /Lake day/ }).getAttribute("href")).toBe(`/trips/${tripId}/plan/days/${ids.day2}`);
    // The card is the hotel page; it doesn't link to itself.
    expect(card.queryByRole("link", { name: "All hotel details" })).toBeNull();
    expect(screen.getByRole("region", { name: "Lakeside Lodge" }).id).toBe(`hotel-${ids.lodge}`);
  });
});

describe("RestaurantsView", () => {
  it("groups places by the meal they are an option for", () => {
    const guide = renderGuide(<RestaurantsView />, { page: "restaurants" });
    const lunch = guide.getByRole("heading", { name: /Lunch/ }).closest("section");

    expect(lunch).not.toBeNull();
    expect(within(lunch as HTMLElement).getAllByText(/Blue Door Cafe|Harbour Kitchen|Corner Bakery/)).toHaveLength(3);
  });
});

describe("TodosView", () => {
  it("groups tasks by category, marks urgent ones and links day tasks to their day", () => {
    const guide = renderGuide(<TodosView />, { page: "todos" });
    const documents = within(guide.getByRole("region", { name: "Documents" }));

    expect(documents.getByText("Urgent")).not.toBeNull();
    expect(documents.getByText("Apply for the visa")).not.toBeNull();
    expect(guide.getByRole("link", { name: /Day 1 · Arrival and drive/ }).getAttribute("href"))
      .toBe(`/trips/${tripId}/plan/days/${ids.day1}#todos`);
  });

  it("ticks a task here as the same record the day page shows", async () => {
    mocks.setTodoStatus.mockResolvedValueOnce({ completedAt: "2030-03-01T08:00:00Z", id: ids.dayTodo, status: "done", version: 2 });
    const guide = renderGuide(<TodosView />, { page: "todos" });

    fireEvent.click(guide.getByRole("checkbox", { name: "Confirm the boat time" }));

    await waitFor(() => expect(mocks.setTodoStatus).toHaveBeenCalledWith(tripId, ids.dayTodo, "done"));
  });

  it("shows a shareable viewer only shareable tasks, without tick boxes", () => {
    const guide = renderGuide(<TodosView />, { model: shareableModel, page: "todos" });

    expect(guide.queryByRole("checkbox")).toBeNull();
    expect(guide.queryByText("Confirm the boat time")).toBeNull();
  });
});

describe("ResourcesView", () => {
  it("lists the trip's resources for members", () => {
    const guide = renderGuide(<ResourcesView />, { page: "resources" });

    expect(guide.getAllByRole("link").length).toBe(trip.resources.length);
  });

  it("has nothing for a shareable viewer", () => {
    const guide = renderGuide(<ResourcesView />, { model: shareableModel, page: "resources" });

    expect(guide.getByText("No resources yet.")).not.toBeNull();
  });
});

describe("DrivingView", () => {
  it("shows the rental with its pick-up and drop-off, then its drives folding open to their stops", () => {
    const guide = renderGuide(<DrivingView />, { page: "driving" });
    const rental = within(guide.getByRole("region", { name: "Lakes Car Hire" }));

    expect(rental.getByText("Compact SUV or similar")).not.toBeNull();
    expect(rental.getByText("Coast Airport, rental desk")).not.toBeNull();
    expect(rental.getByText("Lake Town depot")).not.toBeNull();

    const drive = guide.getByRole("button", { name: /Airport to Lake Town/ });

    expect(drive.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(drive);
    expect(guide.getByText("Cliff lookout")).not.toBeNull();
    expect(guide.getByText("Small car park, arrive early")).not.toBeNull();
    expect(guide.getByRole("link", { name: /Open in Google Maps/ }).getAttribute("href")).toContain("/maps/dir/");
  });

  it("keeps the rental's private details from a shareable viewer", () => {
    renderGuide(<DrivingView />, { model: shareableModel, page: "driving" });

    expect(screen.getByRole("article").textContent).not.toContain("SENTINEL");
  });

  it("says the trip uses no rental car when self-drive is off", () => {
    const guide = renderGuide(<DrivingView />, { model: { ...memberModel, trip: { ...trip, rentsCar: false } }, page: "driving" });

    expect(guide.getByText(/doesn't use a rental car/)).not.toBeNull();
    expect(guide.queryByRole("region", { name: "Lakes Car Hire" })).toBeNull();
  });
});

describe("SettingsView", () => {
  it("edits the trip's details, saving only what changed", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const guide = renderGuide(<SettingsView />, { page: "settings" });
    mocks.getTrip.mockResolvedValue(memberModel);

    expect(guide.getByText("Yes")).not.toBeNull();
    fireEvent.click(guide.getByRole("button", { name: "Edit details" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.click(sheet.getByRole("switch", { name: /renting a car/ }));
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [{ entity: "trip", fields: { rentsCar: false }, op: "update" }],
      expectedRevision: null,
    }));
  });

  it("is read-only for a viewer who can't edit", () => {
    const guide = renderGuide(<SettingsView />, { model: shareableModel, page: "settings" });

    expect(guide.queryByRole("button", { name: "Edit details" })).toBeNull();
  });
});
