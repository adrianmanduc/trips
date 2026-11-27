import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import {
  NO_BUDGET_FILTER, expenseCategoryOf, filterEntries, getBudget, sortEntries, sumEntries
} from "./budget";
import { parseTripDocumentValue } from "./parse-trip-document";

import type { TripSensitive } from "../schema/trip-document";

const trip = tripDocumentSchema.parse(richTripDocument);
const id = (n: number) => `50000000-0000-4000-8000-00000000000${n}`;
const price = (n: number, fields: Record<string, unknown>, target?: TripSensitive["target"]): TripSensitive => ({
  category: "price", fields: { amount: 0, currency: "EUR", ...fields }, id: id(n), ...(target ? { target } : {}),
} as TripSensitive);
const settings = (rates: Record<string, number>, baseCurrency = "EUR"): TripSensitive => ({ category: "budget_settings", fields: { baseCurrency, rates }, id: id(9) });
const withDetails = (sensitive: TripSensitive[]) => ({ ...trip, sensitive });

describe("getBudget", () => {
  it("lists every price, named after what it is attached to, in the category that implies", () => {
    const budget = getBudget(trip);

    // The fixture's one price is the lodge's, in euros: no settings are needed to total one currency.
    expect(budget).toMatchObject({
      baseCurrency: "EUR", count: 1, foreignCurrencies: [], missingRates: [], paid: 0, settings: null, toPay: 640, total: 640,
    });
    expect(budget.groups).toEqual([{
      category: "accommodation",
      entries: [expect.objectContaining({
        amount: 640, converted: 640, currency: "EUR", detail: "SENTINEL-PRICE", id: ids.lodgePrice, paid: false, title: "Lakeside Lodge",
      })],
      subtotal: 640,
    }]);
  });

  it("totals several currencies in the home one with the planner's rates, rounding each cost to cents", () => {
    const budget = getBudget(withDetails([
      settings({ NZD: 0.51, RON: 0.2 }),
      price(1, { amount: 3107.51, currency: "RON" }, { id: ids.lodge, type: "accommodation" }),
      price(2, {
        amount: 1180, currency: "NZD", expenseCategory: "flights", label: "Sydney → Queenstown", paid: true
      }),
      price(3, { amount: 1900, expenseCategory: "flights", label: "Outbound", paid: true }),
      price(4, { amount: 2263.7, currency: "NZD" }, { id: ids.carRental, type: "carRental" }),
    ]));

    expect(budget.baseCurrency).toBe("EUR");
    expect(budget.foreignCurrencies).toEqual(["RON", "NZD"]);
    expect(budget.missingRates).toEqual([]);
    expect(budget.groups.map((group) => [group.category, group.subtotal])).toEqual([
      ["flights", 2501.8], ["accommodation", 621.5], ["car_rental", 1154.49],
    ]);
    expect(budget.groups[0].entries.map((entry) => [entry.title, entry.converted])).toEqual([["Sydney → Queenstown", 601.8], ["Outbound", 1900]]);
    expect(budget).toMatchObject({ paid: 2501.8, toPay: 1775.99, total: 4277.79 });
  });

  it("keeps a currency without a rate out of every total, and says which", () => {
    const budget = getBudget(withDetails([
      settings({ RON: 0.2 }),
      price(1, { amount: 100, currency: "RON", label: "A" }),
      price(2, { amount: 50, currency: "NZD", label: "B" }),
    ]));

    expect(budget.missingRates).toEqual(["NZD"]);
    expect(budget.total).toBe(20);
    expect(budget.groups[0].entries.map((entry) => entry.converted)).toEqual([20, null]);
  });

  it("has no total for several currencies until a home currency is chosen", () => {
    const budget = getBudget(withDetails([price(1, { amount: 100, currency: "RON", label: "A" }), price(2, { amount: 50, currency: "NZD", label: "B" })]));

    expect(budget).toMatchObject({ baseCurrency: null, missingRates: ["RON", "NZD"], total: 0 });
    expect(budget.groups[0].entries.every((entry) => entry.converted === null)).toBe(true);
  });

  it("puts a cost under its own category first, then what its record implies, then Other", () => {
    const of = (detail: TripSensitive) => expenseCategoryOf(detail as Extract<TripSensitive, { category: "price" }>);

    expect(of(price(1, { expenseCategory: "food" }, { id: ids.lodge, type: "accommodation" }))).toBe("food");
    expect(of(price(1, {}, { id: ids.lodge, type: "accommodation" }))).toBe("accommodation");
    expect(of(price(1, {}, { id: ids.carRental, type: "carRental" }))).toBe("car_rental");
    expect(of(price(1, {}, { id: ids.boatBooking, type: "bookingItem" }))).toBe("other");
    expect(of(price(1, {}))).toBe("other");
  });

  it("is empty without prices, whatever else is private", () => {
    expect(getBudget(withDetails(trip.sensitive.filter((detail) => detail.category !== "price")))).toMatchObject({ count: 0, groups: [], total: 0 });
  });
});

describe("filtering and ordering the ledger", () => {
  const entries = getBudget(withDetails([
    settings({ NZD: 0.5 }),
    price(1, { amount: 100, expenseCategory: "flights", label: "Outbound flight", paid: true }),
    price(2, {
      amount: 400, currency: "NZD", expenseCategory: "food", label: "Winery lunch", note: "Mudbrick, two people"
    }),
    price(3, { amount: 50, currency: "RON", label: "Airport taxi" }),
  ])).groups.flatMap((group) => group.entries);
  const titles = (list: typeof entries) => list.map((entry) => entry.title);

  it("keeps the costs that hold every word, in the category and status asked for", () => {
    expect(titles(filterEntries(entries, NO_BUDGET_FILTER))).toEqual(["Outbound flight", "Winery lunch", "Airport taxi"]);
    expect(titles(filterEntries(entries, { ...NO_BUDGET_FILTER, query: "  MUDBRICK two " }))).toEqual(["Winery lunch"]);
    expect(titles(filterEntries(entries, { ...NO_BUDGET_FILTER, category: "flights" }))).toEqual(["Outbound flight"]);
    expect(titles(filterEntries(entries, { ...NO_BUDGET_FILTER, status: "toPay" }))).toEqual(["Winery lunch", "Airport taxi"]);
    expect(filterEntries(entries, { category: "food", query: "taxi", status: "all" })).toEqual([]);
  });

  it("orders by home-currency amount with unconverted costs last, or by name", () => {
    expect(titles(sortEntries(entries, "amount"))).toEqual(["Winery lunch", "Outbound flight", "Airport taxi"]);
    expect(titles(sortEntries(entries, "name"))).toEqual(["Airport taxi", "Outbound flight", "Winery lunch"]);
    expect(titles(sortEntries(entries, "category"))).toEqual(titles(entries));
  });

  it("sums what could be converted", () => {
    expect(sumEntries(entries)).toBe(300);
    expect(sumEntries(filterEntries(entries, { ...NO_BUDGET_FILTER, status: "paid" }))).toBe(100);
  });
});

describe("budget settings in a trip file", () => {
  const document = (sensitive: unknown[]) => ({ ...richTripDocument, sensitive: [...(richTripDocument.sensitive ?? []), ...sensitive] });
  const issuesOf = (sensitive: unknown[]) => {
    const result = parseTripDocumentValue(document(sensitive));

    return result.ok ? [] : result.issues.map((issue) => issue.code);
  };

  it("accepts one settings record for the trip, and a price's category and paid flag", () => {
    expect(issuesOf([
      { category: "budget_settings", fields: { baseCurrency: "EUR", rates: { NZD: 0.51 } }, id: id(1) },
      { category: "price", fields: { amount: 12, currency: "NZD", expenseCategory: "food", paid: true }, id: id(2) },
    ])).toEqual([]);
  });

  it("refuses a second one, one attached to a record, and unknown currencies", () => {
    expect(issuesOf([
      { category: "budget_settings", fields: { baseCurrency: "EUR", rates: {} }, id: id(1) },
      { category: "budget_settings", fields: { baseCurrency: "EUR", rates: {} }, id: id(2) },
    ])).toEqual(["invalid_budget_settings"]);
    expect(issuesOf([
      { category: "budget_settings", fields: { baseCurrency: "EUR", rates: {} }, id: id(1), target: { id: ids.lodge, type: "accommodation" } },
    ])).toEqual(["invalid_budget_settings"]);
    expect(issuesOf([{ category: "budget_settings", fields: { baseCurrency: "EUR", rates: { ZZZ: 2 } }, id: id(1) }])).toEqual(["invalid_currency"]);
  });
});
