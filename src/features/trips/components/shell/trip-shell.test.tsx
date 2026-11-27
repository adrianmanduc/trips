import {
  cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { RICH_TRIP_IDS as ids } from "../../fixtures/rich-trip";
import {
  httpError, memberModel as model, renderWithTrip, shareableModel, richTrip as trip
} from "../../fixtures/trip-test-utils";
import { SummaryView } from "../views/summary-view";

import { ModeSwitch } from "./mode-switch";
import { TripBottomBar } from "./trip-bottom-bar";
import { TripFrameProvider } from "./trip-frame";
import { TripShell } from "./trip-shell";

import type { TripReadModel } from "../../types";

const mocks = vi.hoisted(() => ({ getTrip: vi.fn(), pathname: "/trips/t/plan" }));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../api/service", () => ({ getTrip: mocks.getTrip, listTrips: vi.fn() }));

const tripId = trip.id;

/** With the trip already loaded, unless `cached` is false (the shell then fetches it). */
const renderWith = (ui: React.ReactNode, { cached = true, data = model }: { cached?: boolean, data?: TripReadModel } = {}) =>
  renderWithTrip(ui, { model: cached ? data : undefined });

const notFoundError = () => httpError(404);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
  mocks.pathname = `/trips/${tripId}/plan`;
});

/** Sets the browser's clock, which "today" is worked out from once mounted. */
const setClock = (iso: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
};

describe("TripShell", () => {
  it("shows the trip's guides and days beside the page", () => {
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>);

    const nav = screen.getByRole("navigation", { name: "Trip" });
    expect(within(nav).getByRole("link", { name: "Summary" }).getAttribute("href")).toBe(`/trips/${tripId}/plan`);
    expect(within(nav).getByRole("link", { name: /Lake day/ }).getAttribute("href")).toBe(`/trips/${tripId}/plan/days/${ids.day2}`);
    // A member finds Resources and Save for offline in Settings, not the guide list.
    expect(within(nav).queryByRole("link", { name: "Resources" })).toBeNull();
    expect(within(nav).queryByRole("button", { name: /Save for offline/ })).toBeNull();
    expect(within(nav).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(`/trips/${tripId}/plan/settings`);
    expect(screen.getByText("Page body")).not.toBeNull();
  });

  it("leaves the trip file to Settings, not the sidebar", () => {
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>);

    expect(within(screen.getByRole("navigation", { name: "Trip" })).queryByRole("link", { name: /trip file/ })).toBeNull();
  });

  it("lists the Driving guide only for a trip with a rental car", () => {
    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>);
    expect(within(screen.getByRole("navigation", { name: "Trip" })).getByRole("link", { name: "Driving" })).not.toBeNull();
    cleanup();

    renderWith(<TripShell layout="plan" tripId={tripId}><p>Page body</p></TripShell>, { data: { ...model, trip: { ...trip, rentsCar: false } } });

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
    mocks.pathname = `/trips/${tripId}/plan/preview/full`;
    renderWith(<ModeSwitch layout="plan" tripId={tripId} />);

    expect(screen.getByRole("link", { name: "Travel" }).getAttribute("href")).toBe(`/trips/${tripId}/travel`);
  });

  it("keeps Settings when switching layout: both layouts have it", () => {
    mocks.pathname = `/trips/${tripId}/plan/settings`;
    renderWith(<ModeSwitch layout="plan" tripId={tripId} />);

    expect(screen.getByRole("link", { name: "Travel" }).getAttribute("href")).toBe(`/trips/${tripId}/travel/settings`);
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

  it("has a Map tab, with To-dos under More", async () => {
    mocks.pathname = `/trips/${tripId}/travel/map`;
    renderWith(<TripBottomBar layout="travel" tripId={tripId} />);

    const map = screen.getByRole("link", { name: "Map" });

    expect(map.getAttribute("href")).toBe(`/trips/${tripId}/travel/map`);
    expect(map.getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("link", { name: "To-dos" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "More" }));

    expect(within(await screen.findByRole("dialog")).getByRole("link", { name: "To-dos" }).getAttribute("href")).toBe(`/trips/${tripId}/travel/todos`);
  });

  it("keeps Settings (with Resources and Save for offline), the other layout and the download under More", async () => {
    mocks.pathname = `/trips/${tripId}/plan/days/${ids.day2}`;
    renderWith(<TripBottomBar layout="plan" tripId={tripId} />);

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByRole("link", { name: "Budget" }).getAttribute("href")).toBe(`/trips/${tripId}/plan/budget`);
    expect(within(dialog).queryByRole("link", { name: "Resources" })).toBeNull();
    expect(within(dialog).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(`/trips/${tripId}/plan/settings`);
    expect(within(dialog).getByRole("link", { name: "Switch to Travel" }).getAttribute("href")).toBe(`/trips/${tripId}/travel/days/${ids.day2}`);
    expect(within(dialog).getByRole("link", { name: "Export trip file" }).getAttribute("href")).toBe(`/trips/${tripId}/export`);
    expect(within(dialog).queryByRole("button", { name: /Save for offline/ })).toBeNull();
  });

  it("keeps More short in Travel: Settings, the way to Plan and no trip file", async () => {
    mocks.pathname = `/trips/${tripId}/travel/days/${ids.day2}`;
    renderWith(<TripBottomBar layout="travel" tripId={tripId} />);

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByRole("link", { name: "Switch to Plan" }).getAttribute("href")).toBe(`/trips/${tripId}/plan/days/${ids.day2}`);
    expect(within(dialog).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe(`/trips/${tripId}/travel/settings`);
    expect(within(dialog).queryByRole("link", { name: "Export trip file" })).toBeNull();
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
    // 09:00 on 2 March 2030 in Auckland.
    setClock("2030-03-01T20:00:00Z");
    mocks.pathname = `/trips/${tripId}/travel/days/${ids.day2}`;
    renderWith(<TripBottomBar layout="travel" tripId={tripId} />, { data: during });

    const bar = screen.getByRole("navigation", { name: "Trip" });
    const today = within(bar).getByRole("link", { name: "Today" });

    // Straight to today's day, not through the server's redirect.
    expect(today.getAttribute("href")).toBe(`/trips/${tripId}/travel/days/${ids.day2}`);
    expect(today.getAttribute("aria-current")).toBe("page");
    expect(within(bar).queryByRole("link", { name: "Summary" })).toBeNull();

    fireEvent.click(within(bar).getByRole("button", { name: "Guides" }));
    expect(within(await screen.findByRole("dialog")).getByRole("link", { name: "Summary" })).not.toBeNull();
  });

  it("keeps Summary in Plan, and explains in Days why there is no Today before the trip", async () => {
    const before: TripReadModel = { ...model, today: { daysUntilStart: 12, state: "before", today: "2030-02-17" } };
    // Noon on 17 February 2030 in Auckland.
    setClock("2030-02-16T23:00:00Z");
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

describe("TripShell for a share-link viewer", () => {
  const linkId = "6c9a69d1-a634-470a-8f38-9ee06e670bbd";
  const asViewer = (ui: React.ReactNode, data: TripReadModel = shareableModel) => (
    <TripFrameProvider value={{ base: `/share/${linkId}`, menuItems: <button type="button">Lock this trip</button>, model: data }}>{ui}</TripFrameProvider>
  );

  it("shows the server-loaded trip without fetching it, with every link under the share link", () => {
    mocks.pathname = `/share/${linkId}/travel`;
    // Nothing cached: a fetch would be needed if the shell ignored the frame's trip.
    renderWithTrip(asViewer(<TripShell layout="travel" tripId={tripId}><p>Page body</p></TripShell>));

    const nav = screen.getByRole("navigation", { name: "Trip" });
    expect(screen.getByText("Page body")).not.toBeNull();
    expect(mocks.getTrip).not.toHaveBeenCalled();
    expect(within(nav).getByRole("link", { name: /Lake day/ }).getAttribute("href")).toBe(`/share/${linkId}/travel/days/${ids.day2}`);
    expect(within(nav).queryAllByRole("link").every((link) => link.getAttribute("href")?.startsWith(`/share/${linkId}/`))).toBe(true);
    // No list of trips to go back to, and Highlights has no Resources.
    expect(screen.queryByRole("link", { name: "All trips" })).toBeNull();
    expect(within(nav).queryByRole("link", { name: "Resources" })).toBeNull();
  });

  it("shows no Plan/Travel switch to a viewer, in the header or under More", async () => {
    mocks.pathname = `/share/${linkId}/travel/days/${ids.day2}`;
    renderWithTrip(asViewer(<>
      <ModeSwitch layout="travel" tripId={tripId} />
      <TripBottomBar layout="travel" tripId={tripId} />
    </>));

    expect(screen.queryByRole("link", { name: "Plan" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = within(await screen.findByRole("dialog"));

    expect(sheet.queryByRole("link", { name: /plan/i })).toBeNull();
  });

  it("offers the frame's own items (Lock), but no Settings or member download, under More", async () => {
    mocks.pathname = `/share/${linkId}/plan`;
    renderWithTrip(asViewer(<TripBottomBar layout="plan" tripId={tripId} />));

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = within(await screen.findByRole("dialog"));

    expect(sheet.getByRole("button", { name: "Lock this trip" })).not.toBeNull();
    expect(sheet.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(sheet.queryByRole("link", { name: "Export trip file" })).toBeNull();
    expect(mocks.getTrip).not.toHaveBeenCalled();
  });

  it("lists Resources under More for a Full trip link, whose viewers have no Settings", async () => {
    mocks.pathname = `/share/${linkId}/travel`;
    renderWithTrip(asViewer(<TripBottomBar layout="travel" tripId={tripId} />, { audience: "viewer", content: "complete", today: model.today, trip }));

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = within(await screen.findByRole("dialog"));

    expect(sheet.getByRole("link", { name: "Resources" }).getAttribute("href")).toBe(`/share/${linkId}/travel/resources`);
    expect(sheet.queryByRole("link", { name: "Settings" })).toBeNull();
  });

  it("closes More after one of the frame's links, but leaves it open for its buttons", async () => {
    mocks.pathname = `/share/${linkId}/plan`;
    renderWithTrip(
      <TripFrameProvider
        value={{
          base: `/share/${linkId}`,
          menuItems: (
            <>
              <a href={`/share/${linkId}/download`} onClick={(event) => event.preventDefault()}>Download this trip</a>
              <button type="button">Lock this trip</button>
            </>
          ),
          model: shareableModel,
        }}
      >
        <TripBottomBar layout="plan" tripId={tripId} />
      </TripFrameProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Lock this trip" }));
    expect(screen.queryByRole("dialog")).not.toBeNull();

    // The link is still on the page when its click is over (a removed link goes nowhere,
    // so the download would never start); only then does the sheet close.
    const download = within(screen.getByRole("dialog")).getByRole("link", { name: "Download this trip" });
    fireEvent.click(download);
    expect(download.isConnected).toBe(true);
    expect(screen.queryByRole("dialog")).not.toBeNull();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
