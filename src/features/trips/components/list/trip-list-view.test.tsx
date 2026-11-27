import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup, fireEvent, render, screen, waitFor, within
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import commonMessages from "../../../../../messages/en/common.json";
import countriesMessages from "../../../../../messages/en/countries.json";
import tripsMessages from "../../../../../messages/en/trips.json";

const mocks = vi.hoisted(() => ({
  listTrips: vi.fn(async () => [] as unknown[]),
  confirmImport: vi.fn(),
  deleteTrip: vi.fn(),
  createTrip: vi.fn(),
  duplicateTrip: vi.fn(),
  previewImport: vi.fn(),
  push: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/components/ui/toast", () => ({ toastManager: { add: mocks.toast } }));
vi.mock("../../api/service", () => ({ listTrips: mocks.listTrips }));
vi.mock("../../api/mutations", async (importOriginal) => ({
  // Real mutation options (keys); only the hooks are replaced.
  ...await importOriginal<Record<string, unknown>>(),
  useConfirmImport: () => ({ isPending: false, mutate: mocks.confirmImport }),
  useCreateTrip: () => ({ isPending: false, mutate: mocks.createTrip }),
  useDeleteTrip: () => ({ isPending: false, mutate: mocks.deleteTrip }),
  useDuplicateTrip: () => ({ isPending: false, mutate: mocks.duplicateTrip }),
  usePreviewImport: () => ({ isPending: false, mutate: mocks.previewImport }),
}));

import { tripQueries } from "../../api/queries";

import { TripDialogsProvider, TripListMobileActions } from "./trip-dialogs";
import { TripListView } from "./trip-list-view";

import type { TripListItem } from "../../types";

const trip = (overrides: Partial<TripListItem>): TripListItem => ({
  countries: [],
  endDate: null,
  id: "10000000-0000-4000-8000-000000000001",
  phase: "later",
  revision: 1,
  slug: "trip",
  startDate: null,
  status: "planned",
  summary: null,
  timeZone: "UTC",
  title: "Trip",
  today: null,
  updatedAt: "2030-01-01T00:00:00Z",
  windowMonth: null,
  windowYear: null,
  ...overrides,
});

/**
 * Renders the list as the page composes it, with the list already in the
 * cache, as server loading leaves it (browser loading is covered below).
 */
function renderList(trips: TripListItem[]) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(tripQueries.list().queryKey, trips);

  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={{ common: commonMessages, countries: countriesMessages, trips: tripsMessages }} timeZone="UTC">
        <TripDialogsProvider>
          <TripListView />
          <TripListMobileActions />
        </TripDialogsProvider>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("trip list", () => {
  it("shows an empty state with both ways to start", () => {
    renderList([]);

    expect(screen.getByRole("heading", { name: "Plan your first trip" })).not.toBeNull();
    expect(screen.getAllByRole("button", { name: "New trip" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Import" })).toHaveLength(1);
  });

  it("groups trips and pins the trip in progress with a shortcut to today", () => {
    renderList([
      trip({
        id: "10000000-0000-4000-8000-000000000002", phase: "upcoming", startDate: "2030-06-01", endDate: "2030-06-05", title: "Summer"
      }),
      trip({
        endDate: "2030-03-12",
        id: "10000000-0000-4000-8000-000000000003",
        phase: "now",
        startDate: "2030-03-08",
        title: "Coast",
        today: { dayNumber: 3, sectionId: "20000000-0000-4000-8000-000000000001", title: "Lakes" },
      }),
      trip({ id: "10000000-0000-4000-8000-000000000004", phase: "past", title: "Old", status: "archived" }),
    ]);

    const now = screen.getByRole("region", { name: "Happening now" });
    const shortcut = within(now).getByRole("link", { name: "Today: Day 3 · Lakes" });

    expect(shortcut.getAttribute("href")).toBe("/trips/10000000-0000-4000-8000-000000000003/travel/days/20000000-0000-4000-8000-000000000001");
    expect(within(now).getByRole("link", { name: "Coast" }).getAttribute("href")).toBe("/trips/10000000-0000-4000-8000-000000000003/plan");
    expect(within(screen.getByRole("region", { name: "Coming up" })).getByText("Summer")).not.toBeNull();
    // Past trips start collapsed, with a count.
    expect(screen.getByText("(1)")).not.toBeNull();
    // The status is stored but not shown until trip settings can change it.
    expect(screen.queryByText("Archived")).toBeNull();
  });

  it("offers duplicate with an editable copy name, opening the copy in Plan mode", async () => {
    mocks.duplicateTrip.mockImplementation((_input, { onSuccess }) => onSuccess({ tripId: "copy-id" }));
    renderList([trip({ title: "Coast" })]);

    fireEvent.click(screen.getByRole("button", { name: "Actions for Coast" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Duplicate" }));

    const name = await screen.findByLabelText("Name of the copy");
    expect((name as HTMLInputElement).value).toBe("Coast copy");

    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));

    expect(mocks.duplicateTrip).toHaveBeenCalledWith(
      { input: { operationKey: expect.any(String), title: "Coast copy" }, tripId: "10000000-0000-4000-8000-000000000001" },
      expect.anything(),
    );
    expect(mocks.push).toHaveBeenCalledWith("/trips/copy-id/plan");
  });
});

describe("loading in the browser", () => {
  function renderEmptyCache() {
    return render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <NextIntlClientProvider locale="en" messages={{ common: commonMessages, countries: countriesMessages, trips: tripsMessages }} timeZone="UTC">
          <TripDialogsProvider>
            <TripListView />
          </TripDialogsProvider>
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );
  }

  it("shows a skeleton, then the trips", async () => {
    mocks.listTrips.mockResolvedValueOnce([trip({ phase: "later", title: "Coast" })]);
    const { container } = renderEmptyCache();

    expect(container.querySelector("[aria-busy=true]")).not.toBeNull();
    expect(await screen.findByRole("link", { name: "Coast" })).not.toBeNull();
  });

  it("explains a failed load and retries on request", async () => {
    mocks.listTrips.mockRejectedValueOnce(new Error("server down"));
    renderEmptyCache();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your trips");
    expect(alert.textContent).toContain("nothing was changed");

    mocks.listTrips.mockResolvedValueOnce([trip({ phase: "later", title: "Coast" })]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("link", { name: "Coast" })).not.toBeNull();
  });

  it("says when the browser is offline instead of loading forever", async () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    renderEmptyCache();

    expect(await screen.findByRole("heading", { name: "You're offline" })).not.toBeNull();
    onLine.mockRestore();
  });
});

describe("trip card", () => {
  it("shows the dates, the trip length and the countries in order", () => {
    renderList([trip({
      countries: ["NZ", "AU"], endDate: "2027-02-13", phase: "upcoming", startDate: "2027-01-19", title: "Down under",
    })]);

    expect(screen.getByText("Jan 19 – Feb 13, 2027")).not.toBeNull();
    expect(screen.getByText("26 days")).not.toBeNull();
    expect(screen.getByText("New Zealand, Australia")).not.toBeNull();
  });

  it("lists Import before New trip, the main action last", () => {
    renderList([trip({})]);

    const names = screen.getAllByRole("button").map((button) => button.textContent).filter((name) => /Import|New trip/.test(name ?? ""));
    expect(names.slice(0, 2)).toEqual(["Import", "New trip"]);
  });

  it("deletes only after the trip name is typed, sending the listed revision", async () => {
    mocks.deleteTrip.mockImplementation((_input, { onSuccess }) => onSuccess());
    renderList([trip({ revision: 7, title: "Coast" })]);

    fireEvent.click(screen.getByRole("button", { name: "Actions for Coast" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete trip" }));

    const submit = await screen.findByRole("button", { name: "Delete trip" });
    expect(submit.hasAttribute("disabled")).toBe(true);

    fireEvent.change(screen.getByLabelText("Type the trip name to confirm"), { target: { value: "  coast " } });
    fireEvent.click(screen.getByRole("button", { name: "Delete trip" }));

    expect(mocks.deleteTrip).toHaveBeenCalledWith({ expectedRevision: 7, tripId: "10000000-0000-4000-8000-000000000001" }, expect.anything());
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Coast was deleted", type: "success" }));
  });

  it("leads to the trip's share links, in its Settings", async () => {
    const coast = trip({ title: "Coast" });

    renderList([coast]);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Coast" }));

    const share = await screen.findByRole("menuitem", { name: "Share links" });
    expect(share.getAttribute("href")).toBe(`/trips/${coast.id}/plan/settings`);
  });
});

describe("new trip", () => {
  it("shows what is missing instead of submitting", async () => {
    renderList([]);
    fireEvent.click(screen.getAllByRole("button", { name: "New trip" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Create trip" }));

    expect(screen.getByText("Give the trip a name.")).not.toBeNull();
    expect(mocks.createTrip).not.toHaveBeenCalled();
  });

  it("sends the same operation key when submitted twice, so only one trip is created", async () => {
    renderList([]);
    fireEvent.click(screen.getAllByRole("button", { name: "New trip" })[0]);
    fireEvent.change(await screen.findByLabelText("Trip name"), { target: { value: "  Coast  " } });
    fireEvent.click(screen.getByRole("button", { name: "Create trip" }));
    fireEvent.click(screen.getByRole("button", { name: "Create trip" }));

    expect(mocks.createTrip).toHaveBeenCalledTimes(2);
    const [first, second] = mocks.createTrip.mock.calls.map(([input]) => input);
    expect(first).toMatchObject({ rentsCar: false, title: "Coast" });
    expect(first).not.toHaveProperty("travelWindow");
    expect(second.operationKey).toBe(first.operationKey);
  });

  it("sends rentsCar when the car rental switch is on", async () => {
    renderList([]);
    fireEvent.click(screen.getAllByRole("button", { name: "New trip" })[0]);
    fireEvent.change(await screen.findByLabelText("Trip name"), { target: { value: "Coast" } });
    const rentsCar = screen.getByRole("switch", { name: "We’re renting a car" });
    expect(rentsCar.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(rentsCar);
    fireEvent.click(screen.getByRole("button", { name: "Create trip" }));

    expect(mocks.createTrip).toHaveBeenCalledWith(
      expect.objectContaining({ rentsCar: true, title: "Coast" }),
      expect.anything(),
    );
  });
});

describe("import", () => {
  const chooseFile = (content: string) => {
    const input = document.querySelector<HTMLInputElement>("input[type=file]");
    const file = new File([content], "trip.json", { type: "application/json" });
    Object.defineProperty(file, "text", { value: async () => content });
    fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });
  };

  it("lists the problems of an invalid file and offers another file", async () => {
    mocks.previewImport.mockImplementation((_text, { onSuccess }) => onSuccess({
      issues: [{ code: "newer_version", path: "schemaVersion" }], ok: false,
    }));
    renderList([]);
    fireEvent.click(screen.getAllByRole("button", { name: "Import" })[0]);
    chooseFile("{}");

    expect(await screen.findByText("This file can't be imported")).not.toBeNull();
    expect(screen.getByText(/made by a newer version of TRIPS/)).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Import trip" })).toBeNull();
    expect(screen.getByRole("button", { name: "Choose another file" })).not.toBeNull();
  });

  it("previews a valid file and imports exactly that text", async () => {
    mocks.previewImport.mockImplementation((_text, { onSuccess }) => onSuccess({
      ok: true,
      summary: {
        accommodations: 1,
        carRentals: 1,
        countries: ["NZ"],
        days: 3,
        drivingPlans: 0,
        items: 4,
        notes: 0,
        places: 2,
        privateDetails: 0,
        resources: 0,
        title: "Coast",
        todos: 1,
        travelWindow: { endDate: "2030-03-03", startDate: "2030-03-01" },
        undatedSections: 0,
      },
    }));
    mocks.confirmImport.mockImplementation((_input, { onSuccess }) => onSuccess({ tripId: "new-id" }));
    renderList([]);
    fireEvent.click(screen.getAllByRole("button", { name: "Import" })[0]);
    chooseFile("{\"schemaVersion\":1}");

    expect(await screen.findByText("Ready to import")).not.toBeNull();
    expect(screen.getByText("3 days")).not.toBeNull();
    expect(screen.getByText("1 car rental")).not.toBeNull();
    expect(screen.getByText("New Zealand")).not.toBeNull();
    expect(screen.queryByText(/driving plan/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Import trip" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/trips/new-id/plan"));
    expect(mocks.confirmImport).toHaveBeenCalledWith(
      { document: "{\"schemaVersion\":1}", operationKey: expect.any(String) },
      expect.anything(),
    );
  });
});
