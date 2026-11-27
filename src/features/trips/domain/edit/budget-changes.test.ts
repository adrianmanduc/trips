import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids } from "../../fixtures/rich-trip";
import { tripChangeSetSchema } from "../../schema/trip-changes";

import {
  budgetSettingsChanges, budgetSettingsProblem, budgetSettingsValuesOf, expenseChanges, expenseProblem, expenseValuesOf
} from "./budget-changes";
import { privateDetailsFor } from "./private-details";

import type { ExpenseValues } from "./budget-changes";
import type { TripSensitive } from "../../schema/trip-document";

type Price = Extract<TripSensitive, { category: "price" }>;
type Settings = Extract<TripSensitive, { category: "budget_settings" }>;

const newId = "50000000-0000-4000-8000-000000000001";
const values: ExpenseValues = {
  amount: "120,50", category: "food", currency: "nzd", note: " Lunch for two ", paid: true, title: " Mudbrick lunch ",
};
const lodgePrice: Price = {
  category: "price", fields: { amount: 640, currency: "EUR", label: "Total" }, id: ids.lodgePrice, target: { id: ids.lodge, type: "accommodation" },
};
const settings: Settings = { category: "budget_settings", fields: { baseCurrency: "EUR", rates: { NZD: 0.51 } }, id: "50000000-0000-4000-8000-000000000009" };
const accepted = (changes: unknown[]) => tripChangeSetSchema.safeParse({ changes, expectedRevision: null }).success;

describe("expenses", () => {
  it("creates a new expense for the trip itself, tidied", () => {
    const changes = expenseChanges({
      detail: null, id: newId, sortOrder: 3, values,
    });

    expect(changes).toEqual([{
      entity: "privateDetail",
      fields: {
        category: "price",
        fields: {
          amount: 120.5, currency: "NZD", expenseCategory: "food", label: "Mudbrick lunch", note: "Lunch for two", paid: true,
        },
        sortOrder: 3,
      },
      id: newId,
      op: "create",
    }]);
    expect(accepted(changes)).toBe(true);
  });

  it("edits a cost where it is: it stays attached to its record, at its version", () => {
    const changes = expenseChanges({
      detail: lodgePrice, id: newId, sortOrder: 0, values: { ...values, paid: false, title: "" }, version: 4,
    });

    expect(changes).toEqual([{
      entity: "privateDetail",
      expectedVersion: 4,
      fields: {
        accommodationId: ids.lodge,
        category: "price",
        fields: { amount: 120.5, currency: "NZD", expenseCategory: "food", note: "Lunch for two" },
        sortOrder: 0,
      },
      id: ids.lodgePrice,
      op: "update",
    }]);
    expect(accepted(changes)).toBe(true);
  });

  it("fills the form from a stored cost, or starts an empty one in the home currency", () => {
    expect(expenseValuesOf(lodgePrice, { category: "accommodation", currency: "EUR" })).toEqual({
      amount: "640", category: "accommodation", currency: "EUR", note: "", paid: false, title: "Total",
    });
    expect(expenseValuesOf(null, { category: "other", currency: "EUR" })).toMatchObject({ amount: "", currency: "EUR", paid: false, title: "" });
  });

  it("needs a name unless the cost belongs to a record, a real amount and a currency code", () => {
    expect(expenseProblem({ ...values, title: " " }, false)).toBe("titleRequired");
    expect(expenseProblem({ ...values, title: " " }, true)).toBeNull();
    expect(expenseProblem({ ...values, amount: "about 12" }, false)).toBe("amountInvalid");
    expect(expenseProblem({ ...values, currency: "euro" }, false)).toBe("currencyInvalid");
    expect(expenseProblem(values, false)).toBeNull();
  });
});

describe("budget settings", () => {
  it("offers a rate for each other currency in use, keeping the ones already set", () => {
    expect(budgetSettingsValuesOf(settings, "EUR", ["RON", "NZD"])).toEqual({ baseCurrency: "EUR", rates: { NZD: "0.51", RON: "" } });
    expect(budgetSettingsValuesOf(null, null, ["RON"])).toEqual({ baseCurrency: "", rates: { RON: "" } });
  });

  it("creates the trip's one settings record, without empty rates or one for the home currency", () => {
    const changes = budgetSettingsChanges({
      id: newId, settings: null, sortOrder: 2, values: { baseCurrency: "eur", rates: { EUR: "1", NZD: "0,51", RON: " " } },
    });

    expect(changes).toEqual([{
      entity: "privateDetail",
      fields: { category: "budget_settings", fields: { baseCurrency: "EUR", rates: { NZD: 0.51 } }, sortOrder: 2 },
      id: newId,
      op: "create",
    }]);
    expect(accepted(changes)).toBe(true);
  });

  it("updates the record there is, never making a second", () => {
    expect(budgetSettingsChanges({
      id: newId, settings, sortOrder: 0, values: { baseCurrency: "EUR", rates: { NZD: "0.5" } }, version: 2,
    })).toEqual([expect.objectContaining({ expectedVersion: 2, id: settings.id, op: "update" })]);
  });

  it("needs a currency code, and a positive number for any rate that is typed", () => {
    expect(budgetSettingsProblem({ baseCurrency: "", rates: {} })).toBe("currencyInvalid");
    expect(budgetSettingsProblem({ baseCurrency: "EUR", rates: { NZD: "0" } })).toBe("rateInvalid");
    expect(budgetSettingsProblem({ baseCurrency: "EUR", rates: { NZD: "abc" } })).toBe("rateInvalid");
    expect(budgetSettingsProblem({ baseCurrency: "EUR", rates: { NZD: "", RON: "0.2" } })).toBeNull();
  });

  it("is not one of a record's private details: a sheet listing the trip's own can neither show nor delete it", () => {
    expect(privateDetailsFor([settings, { category: "private_note", fields: { text: "x" }, id: newId }], null).map((detail) => detail.category))
      .toEqual(["private_note"]);
  });
});
