import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup, fireEvent, render, screen, within
} from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { NextIntlClientProvider } from "next-intl";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import commonMessages from "../../../../../messages/en/common.json";
import countriesMessages from "../../../../../messages/en/countries.json";
import tripsMessages from "../../../../../messages/en/trips.json";
import { tripQueries } from "../../api/queries";
import { RICH_TRIP_IDS as ids, richTripDocument } from "../../fixtures/rich-trip";
import { tripDocumentSchema } from "../../schema/trip-document";
import { SummaryView } from "../views/summary-view";

import { ModeSwitch } from "./mode-switch";
import { TripBottomBar } from "./trip-bottom-bar";
import { TripShell } from "./trip-shell";

import type { TripReadModel } from "../../types";

const mocks = vi.hoisted(() => ({ getTrip: vi.fn(), pathname: "/trips/t/plan" }));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../api/service", () => ({ getTrip: mocks.getTrip, listTrips: vi.fn() }));

const trip = tripDocumentSchema.parse(richTripDocument);
const tripId = trip.id;
const model: TripReadModel = {
  audience: "member", revision: 1, today: { state: "undated" }, trip, versions: {},
};

function renderWith(ui: React.ReactNode, { cached = true, data = model }: { cached?: boolean, data?: TripReadModel } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  if (cached) {
    queryClient.setQueryData(tripQueries.detail(tripId).queryKey, data);
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider
        locale="en"
        messages={{ common: commonMessages, countries: countriesMessages, trips: tripsMessages }}
        timeZone="UTC"
      >
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const notFoundError = () => new AxiosError("Not found", "ERR_BAD_REQUEST", undefined, undefined, {
  config: { headers: new AxiosHeaders() }, data: {}, headers: {}, status: 404, statusText: "Not Found",
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.pathname = `/trips/${tripId}/plan`;
});

describe("TripShell", () => {
  it("shows the trip's guides and days beside the page", () => {
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>);

    const nav = screen.getByRole("navigation", { name: "Trip" });
    expect(within(nav).getByRole("link", { name: "Summary" }).getAttribute("href")).toBe(`/trips/${tripId}/plan`);
    expect(within(nav).getByRole("link", { name: /Lake day/ }).getAttribute("href")).toBe(`/trips/${tripId}/plan/days/${ids.day2}`);
    // The complete trip has resources, so its guide is listed.
    expect(within(nav).getByRole("link", { name: "Resources" })).not.toBeNull();
    expect(screen.getByText("Page body")).not.toBeNull();
  });

  it("offers the trip download in the sidebar, in both layouts", () => {
    for (const layout of ["plan", "travel"] as const) {
      renderWith(<TripShell layout={layout} tripId={tripId}><p>Page body</p></TripShell>);
      const nav = screen.getByRole("navigation", { name: "Trip" });

      expect(within(nav).getByRole("link", { name: "Download trip file" }).getAttribute("href")).toBe(`/trips/${tripId}/export`);
      cleanup();
    }
  });

  it("lists the Driving guide only for a trip with a rental car", () => {
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>);
    expect(within(screen.getByRole("navigation", { name: "Trip" })).getByRole("link", { name: "Driving" })).not.toBeNull();
    cleanup();

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(tripQueries.detail(tripId).queryKey, { ...model, trip: { ...trip, rentsCar: false } });
    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={{ common: commonMessages, countries: countriesMessages, trips: tripsMessages }} timeZone="UTC">
          <TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    expect(within(screen.getByRole("navigation", { name: "Trip" })).queryByRole("link", { name: "Driving" })).toBeNull();
  });

  it("links back to the list of trips", () => {
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>);

    expect(screen.getByRole("link", { name: "All trips" }).getAttribute("href")).toBe("/");
  });

  it("links back to the trip's summary from any other trip page", () => {
    mocks.pathname = `/trips/${tripId}/plan/days/${ids.day2}`;
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>);

    expect(screen.queryByRole("link", { name: "All trips" })).toBeNull();
    expect(screen.getByRole("link", { name: trip.title }).getAttribute("href")).toBe(`/trips/${tripId}/plan`);
  });

  it("says when the trip does not exist", async () => {
    mocks.getTrip.mockRejectedValueOnce(notFoundError());
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>, { cached: false });

    expect(await screen.findByRole("heading", { name: "This trip isn't here" })).not.toBeNull();
    expect(screen.queryByText("Page body")).toBeNull();
  });

  it("offers a retry when the trip cannot be loaded", async () => {
    mocks.getTrip.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(model);
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>, { cached: false });

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Page body")).not.toBeNull();
  });
});

describe("ModeSwitch", () => {
  it("keeps the page when switching layout", () => {
    mocks.pathname = `/trips/${tripId}/plan/days/${ids.day2}`;
    renderWith(<ModeSwitch layout="plan" tripId={tripId} />);

    expect(screen.getByRole("link", { name: "Travel" }).getAttribute("href")).toBe(`/trips/${tripId}/travel/days/${ids.day2}`);
    expect(screen.getByRole("link", { name: "Plan" }).getAttribute("aria-current")).toBe("page");
  });

  it("opens the Travel summary from a Plan-only page", () => {
    mocks.pathname = `/trips/${tripId}/plan/settings`;
    renderWith(<ModeSwitch layout="plan" tripId={tripId} />);

    expect(screen.getByRole("link", { name: "Travel" }).getAttribute("href")).toBe(`/trips/${tripId}/travel`);
  });
});

describe("SummaryView", () => {
  it("lists every day with its date, route and night, linking to the day", () => {
    renderWith(<TripShell layout="travel" tripId={tripId}><SummaryView /></TripShell>);

    const list = screen.getByRole("heading", { name: "Day by day" }).nextElementSibling as HTMLElement;
    const rows = within(list).getAllByRole("link");

    expect(rows.map((row) => row.getAttribute("href"))).toEqual(
      trip.sections.map((section) => `/trips/${tripId}/travel/days/${section.id}`),
    );
    expect(within(rows[1]).getByText("Arrival and drive")).not.toBeNull();
    expect(within(rows[1]).getByText("Fri, Mar 1")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: trip.title })).not.toBeNull();
    expect(screen.getByText("New Zealand, Australia")).not.toBeNull();
  });
});

describe("TripBottomBar", () => {
  it("opens the days in a sheet and closes it after choosing one", async () => {
    renderWith(<TripBottomBar layout="travel" tripId={tripId} />);

    fireEvent.click(screen.getByRole("button", { name: "Days" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("link", { name: /Hills/ }));

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers Add an undated day in the Days sheet to Plan editors only", async () => {
    renderWith(<TripBottomBar layout="plan" tripId={tripId} />);
    fireEvent.click(screen.getByRole("button", { name: "Days" }));

    expect(within(await screen.findByRole("dialog")).getByRole("button", { name: "Add an undated day" })).not.toBeNull();
    cleanup();

    renderWith(<TripBottomBar layout="travel" tripId={tripId} />);
    fireEvent.click(screen.getByRole("button", { name: "Days" }));

    expect(within(await screen.findByRole("dialog")).queryByRole("button", { name: "Add an undated day" })).toBeNull();
  });

  it("keeps Resources, Settings, the other layout and the download under More", async () => {
    mocks.pathname = `/trips/${tripId}/plan/days/${ids.day2}`;
    renderWith(<TripBottomBar layout="plan" tripId={tripId} />);

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByRole("link", { name: "Resources" }).getAttribute("href")).toBe(`/trips/${tripId}/plan/resources`);
    expect(within(dialog).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(`/trips/${tripId}/plan/settings`);
    expect(within(dialog).getByRole("link", { name: "Switch to Travel" }).getAttribute("href")).toBe(`/trips/${tripId}/travel/days/${ids.day2}`);
    expect(within(dialog).getByRole("link", { name: "Download trip file" }).getAttribute("href")).toBe(`/trips/${tripId}/export`);
  });

  it("lists only the guides the bar does not already reach", async () => {
    renderWith(<TripBottomBar layout="travel" tripId={tripId} />);

    fireEvent.click(screen.getByRole("button", { name: "Guides" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getAllByRole("link").map((link) => link.textContent))
      .toEqual(["Itinerary", "Hotels", "Driving", "Restaurants & cafés"]);
  });

  it("shows Today in Summary's place in Travel while the trip is in progress", async () => {
    const during: TripReadModel = {
      ...model,
      today: {
        dayNumber: 2, exactMatch: true, sectionId: ids.day2, state: "during", today: "2030-03-02"
      },
    };
    mocks.pathname = `/trips/${tripId}/travel/days/${ids.day2}`;
    renderWith(<TripBottomBar layout="travel" tripId={tripId} />, { data: during });

    const bar = screen.getByRole("navigation", { name: "Trip" });
    const today = within(bar).getByRole("link", { name: "Today" });

    expect(today.getAttribute("href")).toBe(`/trips/${tripId}/travel/today`);
    expect(today.getAttribute("aria-current")).toBe("page");
    expect(within(bar).queryByRole("link", { name: "Summary" })).toBeNull();

    fireEvent.click(within(bar).getByRole("button", { name: "Guides" }));
    expect(within(await screen.findByRole("dialog")).getByRole("link", { name: "Summary" })).not.toBeNull();
  });

  it("keeps Summary in Plan, and explains in Days why there is no Today before the trip", async () => {
    const before: TripReadModel = { ...model, today: { daysUntilStart: 12, state: "before", today: "2030-02-17" } };
    renderWith(<TripBottomBar layout="plan" tripId={tripId} />, { data: before });

    expect(within(screen.getByRole("navigation", { name: "Trip" })).getByRole("link", { name: "Summary" })).not.toBeNull();
    cleanup();

    renderWith(<TripBottomBar layout="travel" tripId={tripId} />, { data: before });
    fireEvent.click(screen.getByRole("button", { name: "Days" }));

    expect(within(await screen.findByRole("dialog")).getByText(/The trip starts in 12 days/)).not.toBeNull();
  });

  it("marks Days as the current tab on a day page", () => {
    mocks.pathname = `/trips/${tripId}/travel/days/${ids.day2}`;
    renderWith(<TripBottomBar layout="travel" tripId={tripId} />);

    const bar = screen.getByRole("navigation", { name: "Trip" });
    expect(within(bar).getByRole("button", { name: "Days" }).className).toContain("text-foreground");
    expect(within(bar).getByRole("link", { name: "Summary" }).getAttribute("aria-current")).toBeNull();
  });
});
