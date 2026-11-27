import {
  cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { RICH_TRIP_IDS as ids } from "../../../fixtures/rich-trip";
import {
  httpError, memberModel, renderWithTrip, shareableModel, stubBrowserApis, richTrip as trip
} from "../../../fixtures/trip-test-utils";
import { TripShell } from "../../shell/trip-shell";
import { SettingsView } from "../settings-view";
import { SummaryView } from "../summary-view";

import { DrivingView } from "./driving-view";
import { HotelsView } from "./hotels-view";
import { ItineraryView } from "./itinerary-view";
import { ResourcesView } from "./resources-view";
import { RestaurantsView } from "./restaurants-view";
import { TodosView } from "./todos-view";

import type { TripReadModel } from "../../../types";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  applyTripChanges: vi.fn(),
  confirmDateRange: vi.fn(),
  deleteTrip: vi.fn(),
  getTrip: vi.fn(),
  importIntoTrip: vi.fn(),
  pathname: "/trips/t/plan",
  previewDateRange: vi.fn(),
  previewImport: vi.fn(),
  replace: vi.fn(),
  setTodoStatus: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn(), replace: mocks.replace }) }));
vi.mock("../../../api/service", () => ({
  applyTripChanges: mocks.applyTripChanges,
  confirmDateRange: mocks.confirmDateRange,
  deleteTrip: mocks.deleteTrip,
  getTrip: mocks.getTrip,
  importIntoTrip: mocks.importIntoTrip,
  listTrips: vi.fn(),
  previewDateRange: mocks.previewDateRange,
  previewImport: mocks.previewImport,
  setTodoStatus: mocks.setTodoStatus,
}));

const tripId = trip.id;

stubBrowserApis();

function renderGuide(ui: ReactNode, { layout = "plan", model = memberModel, page }: { page: string, layout?: "plan" | "travel", model?: TripReadModel }) {
  mocks.getTrip.mockImplementation(() => new Promise(() => undefined));
  mocks.pathname = `/trips/${tripId}/${layout}/${page}`;

  renderWithTrip(<TripShell layout={layout} tripId={tripId}>{ui}</TripShell>, { model });

  return within(screen.queryByRole("article") ?? document.body);
}

/** The Summary, which isn't a guide article. */
function renderSummary(model: TripReadModel) {
  renderGuide(<SummaryView />, { model, page: "" });

  return within(document.body);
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
  it("folds each hotel to its name, dates, nights and area, opening to its details and days", () => {
    const guide = renderGuide(<HotelsView />, { page: "accommodations" });
    const region = guide.getByRole("region", { name: "Lakeside Lodge" });
    const card = within(region);
    const toggle = card.getByRole("button", { name: /^Lakeside Lodge/ });

    expect(region.id).toBe(`hotel-${ids.lodge}`);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.textContent).toContain("3 nights · Lake Town");
    expect(card.queryByText("14:00–18:00")).toBeNull();

    fireEvent.click(toggle);

    expect(card.getByText("14:00–18:00")).not.toBeNull();
    expect(card.getByRole("link", { name: /Lake day/ }).getAttribute("href")).toBe(`/trips/${tripId}/plan/days/${ids.day2}`);
    // The card is the hotel page; it doesn't link to itself, nor repeat its name.
    expect(card.queryByRole("link", { name: "All hotel details" })).toBeNull();
    expect(card.getAllByText("Lakeside Lodge")).toHaveLength(1);
  });

  it("opens the hotel a day's link points at", async () => {
    window.location.hash = `#hotel-${ids.lodge}`;
    const guide = renderGuide(<HotelsView />, { page: "accommodations" });

    await waitFor(() => expect(guide.getByRole("button", { name: /^Lakeside Lodge/ }).getAttribute("aria-expanded")).toBe("true"));
    window.location.hash = "";
  });

  it("marks tonight's hotel in Travel and opens it", () => {
    // Noon on 2 March 2030 in Auckland: day 2, a night at the lodge.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2030-03-01T23:00:00Z"));

    try {
      const guide = renderGuide(<HotelsView />, { layout: "travel", page: "accommodations" });
      const toggle = guide.getByRole("button", { name: /^Lakeside Lodge/ });

      expect(toggle.textContent).toContain("Tonight");
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("RestaurantsView", () => {
  it("groups places by the meal they are an option for", () => {
    const guide = renderGuide(<RestaurantsView />, { page: "restaurants" });
    const lunch = guide.getByRole("heading", { name: /Lunch/ }).closest("section");

    expect(lunch).not.toBeNull();
    expect(within(lunch as HTMLElement).getAllByText(/Blue Door Cafe|Harbour Kitchen|Corner Bakery/)).toHaveLength(3);
  });

  it("highlights the option a day's timeline linked to", () => {
    window.location.hash = `meal-${ids.lunchSlot}-${ids.cafeB}`;
    const guide = renderGuide(<RestaurantsView />, { page: "restaurants" });

    expect(guide.getByText("Harbour Kitchen").className).toContain("text-brand-text");
    expect(guide.getByText("Blue Door Cafe").className).not.toContain("text-brand-text");
    window.location.hash = "";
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

  it("offline, says the trip is a saved copy and offers no ticks or edits", () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    renderGuide(<TodosView />, { page: "todos" });

    expect(screen.getByRole("status").textContent).toMatch(/You're offline\. Showing the trip as saved .*Changes need a connection\./);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Add to-do/ })).toBeNull();
    onLine.mockRestore();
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

  describe("progress and due dates", () => {
    afterEach(() => {
      vi.useRealTimers();
      localStorage.clear();
    });

    /** The visa task is due 1 Feb 2030 and open; the flights are done. */
    const at = (instant: string) => vi.useFakeTimers({ now: new Date(instant), toFake: ["Date"] });

    it("says how many tasks are done, with a progress bar", () => {
      const guide = renderGuide(<TodosView />, { page: "todos" });

      expect(guide.getByText("1 of 3 to-dos done")).not.toBeNull();
      expect(guide.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
    });

    it("hides done tasks on request and remembers it on this device", () => {
      const guide = renderGuide(<TodosView />, { page: "todos" });

      expect(guide.getByText("Book the flights")).not.toBeNull();
      fireEvent.click(guide.getByRole("switch", { name: "Hide done" }));

      expect(guide.queryByText("Book the flights")).toBeNull();
      expect(localStorage.getItem("todosHideDone")).toBe("true");

      cleanup();
      const again = renderGuide(<TodosView />, { page: "todos" });
      expect(again.queryByText("Book the flights")).toBeNull();
      expect(again.getByRole("switch", { name: "Hide done" }).getAttribute("aria-checked")).toBe("true");
    });

    it("lists open tasks due within a week first, and none when nothing is due", () => {
      at("2030-01-28T12:00:00Z");
      const guide = renderGuide(<TodosView />, { page: "todos" });
      const soon = within(guide.getByRole("region", { name: "Due soon" }));

      expect(soon.getByText("Apply for the visa")).not.toBeNull();
      expect(soon.queryByText("Confirm the boat time")).toBeNull();

      cleanup();
      at("2030-01-01T12:00:00Z");
      expect(renderGuide(<TodosView />, { page: "todos" }).queryByRole("region", { name: "Due soon" })).toBeNull();
    });

    it("marks an open task overdue once its date has passed", () => {
      at("2030-02-05T12:00:00Z");
      const guide = renderGuide(<TodosView />, { page: "todos" });

      expect(guide.getAllByText(/^Overdue · was due/).length).toBeGreaterThan(0);
      // No plain "Due …" line is left for it (the "Due soon" heading aside).
      expect(guide.queryByText(/^Due (?!soon)/)).toBeNull();
    });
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

    const drive = guide.getByRole("button", { expanded: false, name: /Airport to Lake Town/ });

    expect(drive.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(drive);
    expect(guide.getByText("Cliff lookout")).not.toBeNull();
    expect(guide.getByText("Small car park, arrive early")).not.toBeNull();
    expect(guide.getByRole("link", { name: /Directions in Google Maps/ }).getAttribute("href")).toContain("/maps/dir/");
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

describe("guide editing (Plan)", () => {
  it("edits a hotel from its card, saving only what changed with its version", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const guide = renderGuide(<HotelsView />, { model: { ...memberModel, versions: { [ids.lodge]: 4 } }, page: "accommodations" });
    mocks.getTrip.mockResolvedValue(memberModel);

    fireEvent.click(guide.getByRole("button", { name: "Edit Lakeside Lodge" }));
    const sheet = within(await screen.findByRole("dialog"));
    // The rarer hotel fields are under More details.
    fireEvent.click(sheet.getByRole("button", { name: /More details/ }));
    fireEvent.change(sheet.getByLabelText("Breakfast"), { target: { value: "Continental, 7–10" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [{
        entity: "accommodation", expectedVersion: 4, fields: { breakfast: "Continental, 7–10" }, id: ids.lodge, op: "update",
      }],
      expectedRevision: null,
    }));
  });

  it("adds a hotel, asking for a name first", async () => {
    const guide = renderGuide(<HotelsView />, { page: "accommodations" });

    fireEvent.click(guide.getByRole("button", { name: "Add hotel" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    expect(sheet.getByText("Give the hotel a name.")).not.toBeNull();
    expect(mocks.applyTripChanges).not.toHaveBeenCalled();
  });

  it("adds a stop to a drive, renumbering the stops at the trip's revision", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const guide = renderGuide(<DrivingView />, { page: "driving" });
    mocks.getTrip.mockResolvedValue(memberModel);

    fireEvent.click(guide.getByRole("button", { name: "Edit Airport to Lake Town" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.click(sheet.getByRole("button", { name: "Add a stop" }));
    const labels = sheet.getAllByLabelText("Stop");
    fireEvent.change(labels.at(-1) as HTMLElement, { target: { value: "Fruit stall" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalled());
    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { expectedRevision: number | null, changes: Record<string, unknown>[] }];

    expect(changeSet.expectedRevision).toBe(1);
    expect(changeSet.changes).toContainEqual({
      entity: "drivingStop", fields: { sortOrder: 0 }, id: ids.stop1, op: "update",
    });
    expect(changeSet.changes).toContainEqual(expect.objectContaining({
      entity: "drivingStop",
      fields: {
        label: "Fruit stall", optional: false, planId: ids.coastDrive, sortOrder: 2,
      },
      op: "create",
    }));
  });

  it("adds a place from the Restaurants page", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const guide = renderGuide(<RestaurantsView />, { page: "restaurants" });
    mocks.getTrip.mockResolvedValue(memberModel);

    // The page is about eating: sights, parking and the like are managed on the Map page.
    expect(guide.queryByText("Lakefront car park")).toBeNull();
    fireEvent.click(guide.getByRole("button", { name: "Add place" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("Name"), { target: { value: "Fish shack" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [expect.objectContaining({
        entity: "place",
        fields: {
          kind: "restaurant", links: [], mealTypes: [], name: "Fish shack", sortOrder: trip.places.length,
        },
        op: "create",
      })],
      expectedRevision: null,
    }));
  });

  it("shows no edit controls in Travel", () => {
    const hotels = renderGuide(<HotelsView />, { layout: "travel", page: "accommodations" });

    expect(hotels.queryByRole("button", { name: /Add hotel|Edit Lakeside Lodge/ })).toBeNull();
    cleanup();
    const driving = renderGuide(<DrivingView />, { layout: "travel", page: "driving" });

    expect(driving.queryByRole("button", { name: /Add drive|Add rental car|Edit Lakes Car Hire/ })).toBeNull();
    cleanup();
    const places = renderGuide(<RestaurantsView />, { layout: "travel", page: "restaurants" });

    expect(places.queryByRole("button", { name: /Add place|Edit Blue Door Cafe/ })).toBeNull();
    expect(places.queryByText("Lakefront car park")).toBeNull();
  });
});

describe("planning editing (Plan)", () => {
  it("moves a to-do category up by renumbering every category at the trip's revision", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const guide = renderGuide(<TodosView />, { page: "todos" });
    mocks.getTrip.mockResolvedValue(memberModel);
    const [first, second] = trip.todoCategories;

    fireEvent.click(guide.getByRole("button", { name: `Move ${second.title} up` }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [
        { entity: "todoCategory", fields: { sortOrder: 0 }, id: second.id, op: "update" },
        { entity: "todoCategory", fields: { sortOrder: 1 }, id: first.id, op: "update" },
      ],
      expectedRevision: 1,
    }));
  });

  it("adds a to-do to a category from that category", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const guide = renderGuide(<TodosView />, { page: "todos" });
    mocks.getTrip.mockResolvedValue(memberModel);
    const category = trip.todoCategories[0];
    const group = within(guide.getByRole("region", { name: category.title }));

    fireEvent.click(group.getByRole("button", { name: "Add to-do" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("To-do"), { target: { value: "Print the tickets" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [expect.objectContaining({
        entity: "todo",
        fields: {
          categoryId: category.id, sortOrder: trip.todos.length, title: "Print the tickets", visibility: "private",
        },
        op: "create",
      })],
      expectedRevision: null,
    }));
  });

  it("adds a resource with an https link only", async () => {
    const guide = renderGuide(<ResourcesView />, { page: "resources" });

    fireEvent.click(guide.getByRole("button", { name: "Add resource" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("Name"), { target: { value: "Tickets" } });
    fireEvent.change(sheet.getByLabelText("Link"), { target: { value: "http://example.test" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    expect(sheet.getByText("Use a web address that starts with https://.")).not.toBeNull();
    expect(mocks.applyTripChanges).not.toHaveBeenCalled();
  });

  it("shows planning notes on the Summary, with trip-wide private details for members only", () => {
    const summary = renderSummary(memberModel);

    expect(summary.getByRole("heading", { name: "Planning notes" })).not.toBeNull();
    expect(summary.getByText("Relaxed pace, short walks only")).not.toBeNull();
    expect(summary.getByText("SENTINEL-PASSPORT")).not.toBeNull();
    expect(summary.getByRole("button", { name: "Add note" })).not.toBeNull();
    cleanup();

    const shared = renderSummary(shareableModel);

    expect(shared.getByText("Relaxed pace, short walks only")).not.toBeNull();
    expect(shared.queryByText("SENTINEL-PASSPORT")).toBeNull();
    expect(shared.queryByRole("button", { name: "Add note" })).toBeNull();
  });
});

describe("Summary private details", () => {
  it("shows trip-wide private details in their own card, in Travel too, even with no planning notes", () => {
    renderGuide(<SummaryView />, { layout: "travel", model: { ...memberModel, trip: { ...trip, planningNotes: [] } }, page: "" });
    const card = within(screen.getByRole("region", { name: "Private details" }));

    expect(card.getByText("SENTINEL-PASSPORT")).not.toBeNull();
    // Nothing to edit in Travel; only the copy buttons.
    expect(card.queryAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Copy Passport"]);
    expect(screen.queryByRole("heading", { name: "Planning notes" })).toBeNull();
  });
});

describe("SettingsView export and import", () => {
  it("imports a file into the trip only after a warning and an explicit confirmation", async () => {
    mocks.previewImport.mockResolvedValueOnce({
      ok: true,
      summary: {
        accommodations: 0,
        carRentals: 0,
        countries: [],
        days: 1,
        drivingPlans: 0,
        items: 2,
        notes: 0,
        places: 1,
        privateDetails: 0,
        resources: 0,
        title: "Lisbon weekend",
        todos: 0,
        travelWindow: undefined,
        undatedSections: 0,
      },
      upgradedFrom: null,
    });
    mocks.importIntoTrip.mockResolvedValueOnce({ revision: 2 });
    mocks.getTrip.mockResolvedValue(memberModel);
    const guide = renderGuide(<SettingsView />, { page: "settings" });

    fireEvent.click(guide.getByRole("button", { name: "Import trip file" }));
    const dialog = within(await screen.findByRole("dialog"));
    const input = document.querySelector("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["{\"schemaVersion\":4}"], "lisbon.trip.json", { type: "application/json" })] } });

    expect(await dialog.findByText("Lisbon weekend")).not.toBeNull();
    expect(dialog.getByText(/saved as a snapshot first/)).not.toBeNull();
    const replace = dialog.getByRole("button", { name: "Replace trip" });

    // Nothing is replaced until the person says they understand.
    expect(replace.hasAttribute("disabled")).toBe(true);
    fireEvent.click(dialog.getByRole("checkbox", { name: /current content will be replaced/ }));
    fireEvent.click(replace);

    await waitFor(() => expect(mocks.importIntoTrip).toHaveBeenCalledWith(tripId, { document: "{\"schemaVersion\":4}", expectedRevision: 1 }));
  });

  const previewOk = {
    ok: true,
    summary: {
      accommodations: 0,
      carRentals: 0,
      countries: [],
      days: 1,
      drivingPlans: 0,
      items: 2,
      notes: 0,
      places: 1,
      privateDetails: 0,
      resources: 0,
      title: "Lisbon weekend",
      todos: 0,
      travelWindow: undefined,
      undatedSections: 0,
    },
    upgradedFrom: null,
  };
  const pickFile = (name: string) => {
    const input = document.querySelector("input[type=file]") as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(["{\"schemaVersion\":4}"], name, { type: "application/json" })] } });
  };

  it("asks again, against the latest version, when the trip changed while the dialog was open", async () => {
    mocks.previewImport.mockResolvedValue(previewOk);
    mocks.importIntoTrip
      .mockRejectedValueOnce(httpError(409, { code: "stale" }))
      .mockResolvedValueOnce({ revision: 4 });
    const guide = renderGuide(<SettingsView />, { page: "settings" });
    // Someone else saved meanwhile: after the refusal the trip refetches at revision 3.
    mocks.getTrip.mockResolvedValue({ ...memberModel, revision: 3 });

    fireEvent.click(guide.getByRole("button", { name: "Import trip file" }));
    const dialog = within(await screen.findByRole("dialog"));
    pickFile("lisbon.trip.json");
    await dialog.findByText("Lisbon weekend");
    fireEvent.click(dialog.getByRole("checkbox", { name: /current content will be replaced/ }));
    fireEvent.click(dialog.getByRole("button", { name: "Replace trip" }));

    // The first try was at the revision the dialog opened with; it's refused, and nothing is resent on its own.
    expect(await dialog.findByText(/changed since you opened this/)).not.toBeNull();
    expect(mocks.importIntoTrip).toHaveBeenNthCalledWith(1, tripId, { document: "{\"schemaVersion\":4}", expectedRevision: 1 });
    expect(dialog.getByRole("button", { name: "Replace trip" }).hasAttribute("disabled")).toBe(true);

    // Choosing the latest version needs a fresh "I understand".
    fireEvent.click(dialog.getByRole("button", { name: "Replace the latest version instead" }));
    const checkbox = dialog.getByRole("checkbox", { name: /current content will be replaced/ });

    expect(checkbox.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(checkbox);
    fireEvent.click(dialog.getByRole("button", { name: "Replace trip" }));

    await waitFor(() => expect(mocks.importIntoTrip).toHaveBeenNthCalledWith(2, tripId, { document: "{\"schemaVersion\":4}", expectedRevision: 3 }));
  });

  it("asks for a fresh confirmation after choosing another file", async () => {
    mocks.previewImport.mockResolvedValue(previewOk);
    const guide = renderGuide(<SettingsView />, { page: "settings" });

    fireEvent.click(guide.getByRole("button", { name: "Import trip file" }));
    const dialog = within(await screen.findByRole("dialog"));
    pickFile("first.trip.json");
    await dialog.findByText("Lisbon weekend");
    fireEvent.click(dialog.getByRole("checkbox", { name: /current content will be replaced/ }));
    pickFile("second.trip.json");
    await dialog.findByText(/second.trip.json/);
    await dialog.findByText("Lisbon weekend");

    expect(dialog.getByRole("checkbox", { name: /current content will be replaced/ }).getAttribute("aria-checked")).toBe("false");
    expect(dialog.getByRole("button", { name: "Replace trip" }).hasAttribute("disabled")).toBe(true);
  });

  it("offers Export and Import to planners only", () => {
    // Export is a plain download link to the export route.
    expect(renderGuide(<SettingsView />, { page: "settings" }).getByRole("link", { name: "Export trip file" }).getAttribute("href"))
      .toBe(`/trips/${tripId}/export`);
    cleanup();
    expect(renderGuide(<SettingsView />, { model: shareableModel, page: "settings" }).queryByRole("button", { name: "Import trip file" })).toBeNull();
  });
});

describe("SettingsView", () => {
  it("edits the trip's details, saving only what changed at the trip's revision", async () => {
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
      // Trip fields have no version of their own: the save checks the trip's revision.
      expectedRevision: 1,
    }));
  });

  it("is read-only for a viewer who can't edit", () => {
    const guide = renderGuide(<SettingsView />, { model: shareableModel, page: "settings" });

    expect(guide.queryByRole("button", { name: "Edit details" })).toBeNull();
  });
});

describe("SettingsView dates and delete (WP9)", () => {
  const conflict = () => httpError(409, { code: "stale" });
  // Removing the dates: every day becomes undated, keeping its content.
  const undatedPreview = (revision: number) => ({
    createdDays: [],
    keptDays: [],
    revision,
    unscheduledDays: [
      { previousDate: "2030-03-01", sectionId: ids.day1 },
      { previousDate: "2030-03-02", sectionId: ids.day2 },
      { previousDate: "2030-03-03", sectionId: ids.day3 },
    ],
  });

  const openChangeDates = async (guide: ReturnType<typeof renderGuide>) => {
    fireEvent.click(guide.getByRole("button", { name: "Change dates" }));

    return within(await screen.findByRole("dialog"));
  };

  it("previews the trip's new dates before changing anything, then confirms at the preview's revision", async () => {
    mocks.previewDateRange.mockResolvedValueOnce(undatedPreview(4));
    mocks.confirmDateRange.mockResolvedValueOnce({ revision: 5 });
    const guide = renderGuide(<SettingsView />, { page: "settings" });
    // Changing the dates refetches the trip; let that settle so the dialog can finish.
    mocks.getTrip.mockResolvedValue(memberModel);
    const dialog = await openChangeDates(guide);

    // The same dates can't be previewed; clearing them can.
    expect((dialog.getByRole("button", { name: "Preview changes" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(dialog.getByRole("button", { name: "Remove the dates" }));
    fireEvent.click(dialog.getByRole("button", { name: "Preview changes" }));

    expect(await dialog.findByText("3 days become undated")).not.toBeNull();
    expect(dialog.getByText("Lake day")).not.toBeNull();
    expect(mocks.previewDateRange).toHaveBeenCalledWith(tripId, { window: null });
    expect(mocks.confirmDateRange).not.toHaveBeenCalled();

    fireEvent.click(dialog.getByRole("button", { name: "Change dates" }));

    await waitFor(() => expect(mocks.confirmDateRange).toHaveBeenCalledWith(tripId, { expectedRevision: 4, window: null }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows an updated preview, and changes nothing, when the trip changed after the preview", async () => {
    mocks.previewDateRange.mockResolvedValueOnce(undatedPreview(4)).mockResolvedValueOnce(undatedPreview(6));
    mocks.confirmDateRange.mockRejectedValueOnce(conflict()).mockResolvedValueOnce({ revision: 7 });
    const guide = renderGuide(<SettingsView />, { page: "settings" });
    // Changing the dates refetches the trip; let that settle so the dialog can finish.
    mocks.getTrip.mockResolvedValue(memberModel);
    const dialog = await openChangeDates(guide);

    fireEvent.click(dialog.getByRole("button", { name: "Remove the dates" }));
    fireEvent.click(dialog.getByRole("button", { name: "Preview changes" }));
    fireEvent.click(await dialog.findByRole("button", { name: "Change dates" }));

    expect(await dialog.findByText(/Someone else changed this trip after your preview/)).not.toBeNull();
    expect(mocks.previewDateRange).toHaveBeenCalledTimes(2);

    // Confirming again uses the new preview's revision.
    fireEvent.click(dialog.getByRole("button", { name: "Change dates" }));
    await waitFor(() => expect(mocks.confirmDateRange).toHaveBeenLastCalledWith(tripId, { expectedRevision: 6, window: null }));
  });

  it("deletes the trip only after its name is typed, then leaves for My trips", async () => {
    mocks.deleteTrip.mockResolvedValueOnce(undefined);
    const guide = renderGuide(<SettingsView />, { page: "settings" });

    fireEvent.click(guide.getByRole("button", { name: "Delete trip" }));
    const dialog = within(await screen.findByRole("dialog"));
    const submit = dialog.getByRole("button", { name: "Delete trip" }) as HTMLButtonElement;

    expect(submit.disabled).toBe(true);
    fireEvent.change(dialog.getByLabelText("Type the trip name to confirm"), { target: { value: trip.title } });
    fireEvent.click(submit);

    await waitFor(() => expect(mocks.deleteTrip).toHaveBeenCalledWith(tripId, 1));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/"));
  });

  it("offers neither to a viewer who can't edit", () => {
    const guide = renderGuide(<SettingsView />, { model: shareableModel, page: "settings" });

    expect(guide.queryByRole("button", { name: "Change dates" })).toBeNull();
    expect(guide.queryByRole("button", { name: "Delete trip" })).toBeNull();
  });

  it("holds the trip's Resources and Save for offline in Plan", () => {
    const guide = renderGuide(<SettingsView />, { page: "settings" });

    expect(guide.getByRole("region", { name: "Resources" })).not.toBeNull();
    expect(guide.getByRole("button", { name: "Add resource" })).not.toBeNull();
    expect(within(guide.getByRole("region", { name: "Save for offline" })).getByRole("button", { name: "Save for offline" })).not.toBeNull();
  });

  it("in Travel, shows only Resources (to read) and Save for offline", () => {
    const guide = renderGuide(<SettingsView />, { layout: "travel", page: "settings" });

    expect(guide.getByRole("region", { name: "Resources" })).not.toBeNull();
    expect(guide.queryByRole("button", { name: "Add resource" })).toBeNull();
    expect(guide.getByRole("button", { name: "Save for offline" })).not.toBeNull();
    expect(guide.queryByRole("button", { name: "Edit details" })).toBeNull();
    expect(guide.queryByRole("button", { name: "Delete trip" })).toBeNull();
    expect(guide.queryByText("Only people who plan this trip can change its settings.")).toBeNull();
  });
});
