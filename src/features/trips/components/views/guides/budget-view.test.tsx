import {
  cleanup, fireEvent, screen, waitFor, within
} from "@testing-library/react";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import { projectShareable } from "../../../domain/project-trip";
import { RICH_TRIP_IDS as ids } from "../../../fixtures/rich-trip";
import {
  memberModel, renderWithTrip, stubBrowserApis, richTrip as trip
} from "../../../fixtures/trip-test-utils";
import { guidesFor } from "../../shell/trip-guides";
import { TripShell } from "../../shell/trip-shell";

import { BudgetView } from "./budget-view";

import type { TripSensitive } from "../../../schema/trip-document";
import type { TripReadModel } from "../../../types";

const mocks = vi.hoisted(() => ({ applyTripChanges: vi.fn(), getTrip: vi.fn(), pathname: "" }));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname, useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("../../../api/service", () => ({ applyTripChanges: mocks.applyTripChanges, getTrip: mocks.getTrip, listTrips: vi.fn() }));
stubBrowserApis();

const settingsId = "50000000-0000-4000-8000-000000000009";
const flightId = "50000000-0000-4000-8000-000000000002";
const sensitive: TripSensitive[] = [
  ...trip.sensitive,
  { category: "budget_settings", fields: { baseCurrency: "EUR", rates: { NZD: 0.51 } }, id: settingsId },
  {
    category: "price",
    fields: {
      amount: 1180, currency: "NZD", expenseCategory: "flights", label: "Sydney → Queenstown", paid: true
    },
    id: flightId
  },
  { category: "price", fields: { amount: 500, currency: "RON", label: "Airport taxi" }, id: "50000000-0000-4000-8000-000000000003" },
];
const member: TripReadModel = { ...memberModel, trip: { ...trip, sensitive } };
const full: TripReadModel = { audience: "viewer", content: "complete", today: { state: "undated" }, trip: member.trip } as TripReadModel;
const highlights: TripReadModel = { audience: "viewer", content: "shareable", today: { state: "undated" }, trip: projectShareable(trip) };

function renderBudget({ layout = "plan", model = member }: { layout?: "plan" | "travel", model?: TripReadModel } = {}) {
  mocks.getTrip.mockImplementation(() => new Promise(() => undefined));
  mocks.pathname = `/trips/${trip.id}/${layout}/budget`;
  renderWithTrip(<TripShell layout={layout} tripId={trip.id}><BudgetView /></TripShell>, { model });

  return within(screen.getByRole("article"));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("BudgetView", () => {
  it("totals the trip's costs in the home currency, by category, and says what has no rate", () => {
    const page = renderBudget();
    const summary = within(page.getByRole("region", { name: "Budget summary" }));

    // €640 lodge + NZ$1,180 × 0.51; the RON taxi has no rate, so it is in no total.
    expect(summary.getByText("€1,241.80")).toBeTruthy();
    expect(summary.getByText("€601.80")).toBeTruthy();
    expect(summary.getByText("€640.00")).toBeTruthy();
    expect(summary.getByText("Not in the total: costs in RON, which have no rate yet.")).toBeTruthy();
    expect(summary.getByText("Planning rates, not bank rates: 1 NZD = 0.51 EUR.")).toBeTruthy();

    expect(page.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Flights", "Accommodation", "Other"]);

    const flights = within(page.getByRole("region", { name: "Flights" }));

    expect(flights.getByText("Sydney → Queenstown")).toBeTruthy();
    expect(flights.getByText("NZ$1,180.00")).toBeTruthy();
    expect(flights.getByText("Paid")).toBeTruthy();
    expect(within(page.getByRole("region", { name: "Accommodation" })).getByText("Lakeside Lodge")).toBeTruthy();
    expect(within(page.getByRole("region", { name: "Other" })).getByText("No rate yet")).toBeTruthy();
  });

  it("lets a planner in Plan add an expense, saved as a cost of the trip itself", async () => {
    mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

    const page = renderBudget();

    fireEvent.click(page.getByRole("button", { name: "Add expense" }));

    const sheet = within(await screen.findByRole("dialog"));

    fireEvent.change(sheet.getByRole("textbox", { name: /What it is/ }), { target: { value: "Fuel" } });
    fireEvent.change(sheet.getByRole("textbox", { name: /Amount/ }), { target: { value: "80" } });
    // The home currency is filled in.
    expect((sheet.getByRole("textbox", { name: /Currency/ }) as HTMLInputElement).value).toBe("EUR");
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { op: string, fields: { category: string, fields: Record<string, unknown> } }[] }];

    expect(changeSet.changes).toEqual([expect.objectContaining({ entity: "privateDetail", op: "create" })]);
    expect(changeSet.changes[0].fields).toMatchObject({ category: "price", fields: { amount: 80, currency: "EUR", expenseCategory: "other", label: "Fuel" } });
    expect(changeSet.changes[0].fields).not.toHaveProperty("accommodationId");
  });

  it("edits a hotel's cost where it is, keeping it the hotel's", async () => {
    mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

    const page = renderBudget();

    fireEvent.click(page.getByRole("button", { name: "Edit Lakeside Lodge" }));

    const sheet = within(await screen.findByRole("dialog"));

    expect(sheet.getByText("This cost belongs to Lakeside Lodge. A label is optional.")).toBeTruthy();
    fireEvent.click(sheet.getByRole("switch", { name: /Paid/ }));
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: { id: string, op: string, fields: Record<string, unknown> }[] }];

    expect(changeSet.changes).toEqual([expect.objectContaining({ id: ids.lodgePrice, op: "update" })]);
    expect(changeSet.changes[0].fields).toMatchObject({
      accommodationId: ids.lodge,
      fields: {
        amount: 640, currency: "EUR", expenseCategory: "accommodation", label: "SENTINEL-PRICE", paid: true
      },
    });
  });

  it("saves the home currency and rates as the trip's one settings record", async () => {
    mocks.applyTripChanges.mockResolvedValue({ revision: 2 });

    const page = renderBudget();

    fireEvent.click(page.getByRole("button", { name: "Currency and rates" }));

    const sheet = within(await screen.findByRole("dialog"));

    expect((sheet.getByRole("textbox", { name: /Rate for NZD/ }) as HTMLInputElement).value).toBe("0.51");
    fireEvent.change(sheet.getByRole("textbox", { name: /Rate for RON/ }), { target: { value: "0,2" } });
    fireEvent.click(sheet.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mocks.applyTripChanges).toHaveBeenCalledTimes(1));

    const [, changeSet] = mocks.applyTripChanges.mock.calls[0] as [string, { changes: unknown[] }];

    expect(changeSet.changes).toEqual([expect.objectContaining({
      fields: expect.objectContaining({ category: "budget_settings", fields: { baseCurrency: "EUR", rates: { NZD: 0.51, RON: 0.2 } } }),
      id: settingsId,
      op: "update",
    })]);
  });

  it("is read-only in Travel and for a Full trip link", () => {
    for (const options of [{ layout: "travel" as const }, { model: full }]) {
      const page = renderBudget(options);

      expect(page.getByText("€1,241.80")).toBeTruthy();
      expect(page.queryByRole("button", { name: "Add expense" })).toBeNull();
      expect(page.queryByRole("button", { name: "Currency and rates" })).toBeNull();
      expect(page.queryByRole("button", { name: /^Edit / })).toBeNull();
      cleanup();
    }
  });

  it("does not exist for a Highlights viewer: no entry in the navigation, and nothing on the page", () => {
    expect(guidesFor(highlights.trip).map((guide) => guide.key)).not.toContain("budget");
    expect(guidesFor(member.trip).map((guide) => guide.key)).toContain("budget");
    expect(JSON.stringify(highlights.trip)).not.toContain("SENTINEL-PRICE");

    const page = renderBudget({ model: highlights });

    expect(page.getByText("No costs recorded yet.")).toBeTruthy();
    expect(page.queryByText(/€/)).toBeNull();
  });
});
