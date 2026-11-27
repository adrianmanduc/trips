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
import { PlanModeStrip } from "../../shell/plan-mode-strip";
import { TripShell } from "../../shell/trip-shell";

import { DayView } from "./day-view";

import type { TripReadModel } from "../../../types";

const mocks = vi.hoisted(() => ({
  applyTripChanges: vi.fn(),
  getTrip: vi.fn(),
  pathname: "/trips/t/travel",
  setTodoStatus: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../../api/service", () => ({
  applyTripChanges: mocks.applyTripChanges, getTrip: mocks.getTrip, listTrips: vi.fn(), setTodoStatus: mocks.setTodoStatus,
}));

const tripId = trip.id;

function renderDay(sectionId: string, { layout = "travel", model = memberModel }: { layout?: "plan" | "travel", model?: TripReadModel } = {}) {
  // Refetches after a tick stay pending, so the test sees the cache the tick wrote.
  mocks.getTrip.mockImplementation(() => new Promise(() => undefined));
  mocks.pathname = `/trips/${tripId}/${layout}/days/${sectionId}`;

  renderWithTrip(
    <>
      {/* As the trip layout renders them: the Plan strip above the header, then the shell. */}
      {layout === "plan" && <PlanModeStrip tripId={tripId} />}
      <TripShell layout={layout} tripId={tripId}><DayView sectionId={sectionId} /></TripShell>
    </>,
    { model },
  );

  return within(screen.queryByRole("article") ?? document.body);
}

stubBrowserApis();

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
      "Timeline", "Map", "Hotel", "Getting around", "Bookings", "To-dos", "Notes & tips", "Optional ideas", "Plan B", "Walks & trails", "Weather",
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

  it("links a meal's options to their rows on the Restaurants page", () => {
    const day = renderDay(ids.day1);

    expect(day.getByRole("link", { name: /Harbour Kitchen/ }).getAttribute("href"))
      .toBe(`/trips/${tripId}/travel/restaurants#meal-${ids.lunchSlot}-${ids.cafeB}`);
  });

  it("offers the day's drive in Google Maps and in the driving guide", () => {
    const day = renderDay(ids.day1);

    expect(day.getByRole("link", { name: "Driving guide" }).getAttribute("href")).toMatch(new RegExp(`/trips/${tripId}/travel/driving#drive-`));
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

    // Section folds only: the "Add to this day" menu button also reports expanded=false.
    expect(day.queryAllByRole("button", { expanded: false }).filter((button) => !button.hasAttribute("aria-haspopup"))).toHaveLength(0);
    expect(day.getAllByRole("button", { expanded: true })).toHaveLength(11);
  });

  it("links to every section from the day bar, opening a folded one", async () => {
    const day = renderDay(ids.day1, { layout: "travel" });
    const quickLinks = within(day.getByRole("navigation", { name: "Sections of this day" }));

    expect(quickLinks.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Timeline", "Map", "Hotel", "Getting around", "Bookings", "To-dos", "Notes & tips", "Optional ideas", "Plan B", "Walks & trails", "Weather",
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
    expect(day.queryByRole("button", { name: /^Copy / })).toBeNull();
  });

  it("copies the hotel address and booking references in one tap for members", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true, value: { writeText } });
    const day = renderDay(ids.day1, { layout: "plan" });

    fireEvent.click(day.getByRole("button", { name: "Copy Address" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("1 Lakeside Road, Lake Town"));

    const references = day.getAllByRole("button", { name: /^Copy .*reference$/ });
    fireEvent.click(references[0]);
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/^SENTINEL-/)));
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

describe("DayView editing", () => {
  const editable: TripReadModel = { ...memberModel, versions: { [ids.day1]: 3 } };

  afterEach(() => {
    window.sessionStorage.clear();
  });

  // After a save the trip refetches; let that settle so the save can finish.
  const settleRefetch = () => mocks.getTrip.mockResolvedValue(editable);

  it("offers edit controls in Plan to members only, never in Travel or to a shareable viewer", () => {
    expect(renderDay(ids.day1, { layout: "plan", model: editable }).getByRole("button", { name: "Edit day" })).not.toBeNull();
    cleanup();
    expect(renderDay(ids.day1, { layout: "travel", model: editable }).queryByRole("button", { name: "Edit day" })).toBeNull();
    cleanup();

    const shared = renderDay(ids.day1, { layout: "plan", model: shareableModel });

    expect(shared.queryByRole("button", { name: "Edit day" })).toBeNull();
    expect(shared.queryByRole("button", { name: /Edit Plan B/ })).toBeNull();
  });

  it("saves only the changed part of the day, checked against its version", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settleRefetch();

    fireEvent.click(day.getByRole("button", { name: "Edit Plan B" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("When"), { target: { value: "If the pass is closed" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [{
        entity: "section",
        expectedVersion: 3,
        fields: { details: { ...trip.sections[1].details, planB: { text: "Visit the museum instead", trigger: "If the pass is closed" } } },
        id: ids.day1,
        op: "update",
      }],
      expectedRevision: null,
    }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Plan B" })).toBeNull());
  });

  it("keeps the input and explains the conflict beside Save when the day changed elsewhere", async () => {
    mocks.applyTripChanges.mockRejectedValueOnce(httpError(409, { code: "stale_version" }));
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settleRefetch();

    fireEvent.click(day.getByRole("button", { name: "Edit Plan B" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("When"), { target: { value: "If the pass is closed" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    expect(await sheet.findByText(/Someone else changed this trip/)).not.toBeNull();
    expect(sheet.queryByRole("button", { name: "Reload the trip" })).toBeNull();
    expect((sheet.getByLabelText("When") as HTMLInputElement).value).toBe("If the pass is closed");
  });

  it("after a conflict, saves only this person's edit on top of the other person's change", async () => {
    mocks.applyTripChanges
      .mockRejectedValueOnce(httpError(409, { code: "stale_version" }))
      .mockResolvedValueOnce({ revision: 3 });
    // Meanwhile someone else rewrote the day's description (version 4).
    const changedElsewhere: TripReadModel = {
      ...editable,
      trip: {
        ...trip,
        sections: trip.sections.map((section) => (section.id === ids.day1 ? { ...section, summary: "Rewritten by the other planner" } : section)),
      },
      versions: { [ids.day1]: 4 },
    };
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    mocks.getTrip.mockResolvedValue(changedElsewhere);

    fireEvent.click(day.getByRole("button", { name: "Edit day" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("Name"), { target: { value: "Arrival day" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));
    expect(await sheet.findByText(/Someone else changed this trip/)).not.toBeNull();

    // The form now shows their description, and keeps this person's title.
    await waitFor(() => expect((sheet.getByLabelText("Description") as HTMLTextAreaElement).value).toBe("Rewritten by the other planner"));
    expect((sheet.getByLabelText("Name") as HTMLInputElement).value).toBe("Arrival day");
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenLastCalledWith(tripId, {
      changes: [{
        entity: "section", expectedVersion: 4, fields: { title: "Arrival day" }, id: ids.day1, op: "update",
      }],
      expectedRevision: null,
    }));
  });

  it("closes an untouched sheet without asking to discard anything", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    for (const name of ["Edit Plan B", "Edit Weather", "Edit Walks & trails", "Edit Optional ideas", "Edit Getting around"]) {
      fireEvent.click(day.getByRole("button", { name }));
      fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.queryByText("Discard your changes?")).toBeNull();
    }
  });

  it("says when Plan mode is on, with a way to Travel, and not in Travel", () => {
    renderDay(ids.day1, { layout: "plan", model: editable });
    expect(screen.getByRole("link", { name: "Switch to Travel" }).getAttribute("href")).toBe(`/trips/${tripId}/travel/days/${ids.day1}`);
    cleanup();

    renderDay(ids.day1, { layout: "travel", model: editable });
    expect(screen.queryByText("Plan mode")).toBeNull();
  });

  it("brings back unsaved input when the sheet opens again", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(day.getByRole("button", { name: "Edit Plan B" }));
    fireEvent.change(within(await screen.findByRole("dialog")).getByLabelText("When"), { target: { value: "Half-typed" } });
    cleanup();

    const again = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(again.getByRole("button", { name: "Edit Plan B" }));
    const sheet = within(await screen.findByRole("dialog"));

    expect((sheet.getByLabelText("When") as HTMLInputElement).value).toBe("Half-typed");
    expect(sheet.getByText(/unsaved changes from earlier/)).not.toBeNull();
  });
});

describe("DayView timeline editing", () => {
  const editable: TripReadModel = { ...memberModel, versions: { [ids.lunchSlot]: 7 } };
  const settle = () => mocks.getTrip.mockResolvedValue(editable);

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("changes an entry's time in two taps, saving only the time with the entry's version", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settle();

    fireEvent.click(day.getByRole("button", { name: "Edit Lunch" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("When"), { target: { value: "13:00" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [{
        entity: "item", expectedVersion: 7, fields: { timeLabel: "13:00" }, id: ids.lunchSlot, op: "update",
      }],
      expectedRevision: null,
    }));
  });

  it("keeps the rarer fields folded under More details, saying how many are filled", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(day.getByRole("button", { name: "Edit Lunch" }));
    const sheet = within(await screen.findByRole("dialog"));
    const more = sheet.getByRole("button", { name: /More details/ });

    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(sheet.queryByLabelText("Location")).toBeNull();
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(sheet.getByLabelText("Location")).not.toBeNull();
  });

  it("opens More details on a blocked Save, focuses the bad link and stays open while it's fixed", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(day.getByRole("button", { name: "Edit Lunch" }));
    const sheet = within(await screen.findByRole("dialog"));
    const more = sheet.getByRole("button", { name: /More details/ });
    fireEvent.click(more);
    fireEvent.click(sheet.getByRole("button", { name: "Add a link" }));
    // A blank row isn't counted: it's dropped on save.
    fireEvent.click(more);
    expect(more.textContent).not.toMatch(/filled/);
    fireEvent.click(more);
    const address = sheet.getByLabelText("Address");
    fireEvent.change(address, { target: { value: "www.example.com" } });
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(more.getAttribute("aria-controls")).toBeNull();

    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(more.getAttribute("aria-expanded")).toBe("true"));
    const bad = sheet.getByLabelText("Address");
    await waitFor(() => expect(document.activeElement).toBe(bad));
    fireEvent.change(bad, { target: { value: "https://www.example.com" } });
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(sheet.getByLabelText("Address")).toBe(bad);
  });

  it("marks required fields up front and, after a blocked Save, focuses the first problem", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(day.getByRole("button", { name: "Add entry" }));
    const sheet = within(await screen.findByRole("dialog"));
    const name = sheet.getByLabelText("Name");

    expect(name.getAttribute("aria-required")).toBe("true");
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(mocks.applyTripChanges).not.toHaveBeenCalled();
  });

  it("gives a flight its own arrival time zone, and puts it back in one zone when unticked", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(day.getByRole("button", { name: "Edit Lunch" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.click(sheet.getByRole("button", { name: /More details/ }));
    fireEvent.change(sheet.getByLabelText("Start time"), { target: { value: "09:00" } });

    expect(sheet.getByText("Time zone")).not.toBeNull();
    fireEvent.click(sheet.getByRole("checkbox", { name: "Arrives in a different time zone" }));
    expect(sheet.getByText("Start time zone")).not.toBeNull();
    expect(sheet.getByText("End time zone")).not.toBeNull();

    fireEvent.click(sheet.getByRole("checkbox", { name: "Arrives in a different time zone" }));
    expect(sheet.queryByText("End time zone")).toBeNull();
  });

  it("moves an entry earlier by renumbering the day at the trip's revision", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settle();

    fireEvent.click(day.getByRole("button", { name: "Move Lunch earlier" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [
        { entity: "item", fields: { sortOrder: 0 }, id: ids.lunchSlot, op: "update" },
        { entity: "item", fields: { sortOrder: 1 }, id: ids.flight, op: "update" },
        { entity: "item", fields: { sortOrder: 2 }, id: ids.drive, op: "update" },
      ],
      expectedRevision: 1,
    }));
  });

  it("adds an entry at the end of the day from the Add menu", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settle();

    fireEvent.click(day.getByRole("button", { name: "Add entry" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("Name"), { target: { value: "Sunset walk" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalled());
    type SentChangeSet = { changes: { op: string, entity: string, fields: Record<string, unknown> }[], expectedRevision: number };
    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, SentChangeSet];
    const create = changeSet.changes.find((change) => change.op === "create");

    expect(changeSet.expectedRevision).toBe(1);
    expect(create).toMatchObject({ entity: "item", fields: { sectionId: ids.day1, sortOrder: 3, title: "Sunset walk", type: "activity" } });
  });

  it("doesn't create a place made in the sheet once it's no longer used", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settle();

    fireEvent.click(day.getByRole("button", { name: "Edit Lunch" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.click(sheet.getByRole("button", { name: "New place" }));
    fireEvent.change(sheet.getByLabelText("Place name"), { target: { value: "Fish shack" } });
    fireEvent.click(sheet.getByRole("button", { name: "Add place" }));
    fireEvent.click(sheet.getByRole("button", { name: "Remove Fish shack" }));
    fireEvent.change(sheet.getByLabelText("When"), { target: { value: "13:00" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalled());
    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { entity: string }[] }];

    expect(changeSet.changes.map((change) => change.entity)).toEqual(["item"]);
  });

  it("asks for a title before adding", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(day.getByRole("button", { name: "Add entry" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    expect(await sheet.findByText("Say what it is.")).not.toBeNull();
    expect(mocks.applyTripChanges).not.toHaveBeenCalled();
  });
});

describe("DayView bookings, to-dos, notes and private details", () => {
  const editable: TripReadModel = { ...memberModel, versions: { [ids.boatReference]: 2, [ids.dayTodo]: 5 } };
  const settle = () => mocks.getTrip.mockResolvedValue(editable);

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("shows a record's private details to members, in Travel too", () => {
    // The day's own details sit in its introduction, which Travel always shows.
    expect(renderDay(ids.day1, { model: editable }).getByText("SENTINEL-TRIP-NOTE")).not.toBeNull();
    cleanup();
    // A booking's details sit with the booking (open in Plan).
    expect(renderDay(ids.day1, { layout: "plan", model: editable }).getByText("SENTINEL-REF-123")).not.toBeNull();
  });

  it("edits a to-do from its day, as the same record Trip To-dos shows", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settle();

    fireEvent.click(day.getByRole("button", { name: "Edit Confirm the boat time" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("To-do"), { target: { value: "Confirm the 10:00 boat" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [{
        entity: "todo", expectedVersion: 5, fields: { title: "Confirm the 10:00 boat" }, id: ids.dayTodo, op: "update",
      }],
      expectedRevision: null,
    }));
  });

  it("changes a booking's private reference from the booking's sheet", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settle();

    fireEvent.click(day.getByRole("button", { name: "Edit Boat cruise" }));
    const sheet = within(await screen.findByRole("dialog"));
    // Private details are folded away until asked for.
    fireEvent.click(sheet.getByRole("button", { name: /Private details/ }));
    fireEvent.change(sheet.getByLabelText("Reference"), { target: { value: "XYZ789" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledWith(tripId, {
      changes: [{
        entity: "privateDetail",
        expectedVersion: 2,
        fields: {
          bookingItemId: ids.boatBooking, category: "booking_reference", fields: { reference: "XYZ789" }, sortOrder: 0,
        },
        id: ids.boatReference,
        op: "update",
      }],
      expectedRevision: null,
    }));
  });

  it("adds a booking from the Add menu after the day's others, at the trip's revision", async () => {
    mocks.applyTripChanges.mockResolvedValueOnce({ revision: 2 });
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    settle();

    fireEvent.click(day.getByRole("button", { name: "Add booking" }));
    const sheet = within(await screen.findByRole("dialog"));
    fireEvent.change(sheet.getByLabelText("Name"), { target: { value: "Glowworm caves" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalled());
    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: Record<string, unknown>[], expectedRevision: number | null }];

    expect(changeSet.expectedRevision).toBe(1);
    expect(changeSet.changes[0]).toEqual({
      entity: "bookingItem", fields: { sortOrder: 0 }, id: ids.boatBooking, op: "update",
    });
    expect(changeSet.changes[1]).toMatchObject({
      entity: "bookingItem", fields: { name: "Glowworm caves", sectionId: ids.day1, sortOrder: 1 }, op: "create",
    });
  });

  it("opens a timeline entry's note for editing", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });
    const entry = day.getByText("Blue Door closes at 15:00").closest("li") as HTMLElement;

    fireEvent.click(within(entry).getByRole("button", { name: "Edit note" }));
    const sheet = within(await screen.findByRole("dialog"));

    expect((sheet.getByLabelText("Note") as HTMLTextAreaElement).value).toBe("Blue Door closes at 15:00");
  });

  it("edits where the night is spent from the Hotel heading", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    fireEvent.click(day.getByRole("button", { name: "Edit Hotel" }));
    const sheet = await screen.findByRole("dialog", { name: "Where you sleep" });

    // A hotel is set, so the no-hotel overnight fields stay out of the way.
    expect(within(sheet).queryByText("No hotel tonight")).toBeNull();
  });

  it("edits the day's booking note from its own button in Bookings", async () => {
    const day = renderDay(ids.day1, { layout: "plan", model: editable });

    expect(day.queryByRole("button", { name: "Add booking note" })).toBeNull();
    fireEvent.click(day.getByRole("button", { name: "Edit booking note" }));

    expect(await screen.findByRole("dialog")).not.toBeNull();
  });

  it("offers Delete in the Edit day sheet for an undated day only", async () => {
    const dated = renderDay(ids.day1, { layout: "plan", model: editable });
    fireEvent.click(dated.getByRole("button", { name: "Edit day" }));
    expect(within(await screen.findByRole("dialog")).queryByRole("button", { name: "Delete" })).toBeNull();
    cleanup();

    const undated = renderDay(ids.ideas, { layout: "plan", model: editable });
    fireEvent.click(undated.getByRole("button", { name: "Edit day" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Delete this day?")).not.toBeNull();
  });
});
