import { TEXT_LIMITS } from "../../schema/limits";

import { TARGET_KEYS, parseAmount } from "./private-details";

import type { TripChange } from "../../schema/trip-changes";
import type { ExpenseCategory, TripSensitive } from "../../schema/trip-document";

/*
 * Editing the budget. An expense is a `price` private detail: one added on
 * the budget page belongs to the trip itself; one attached to a hotel, a
 * booking or a rental stays attached and is the same record its own sheet
 * edits. The settings (home currency, rates) are the trip's one
 * `budget_settings` private detail. A private detail update carries every
 * field, so these build whole records.
 */

type PriceDetail = Extract<TripSensitive, { category: "price" }>;
type SettingsDetail = Extract<TripSensitive, { category: "budget_settings" }>;

const CURRENCY = /^[A-Z]{3}$/;

export type ExpenseValues = {
  title: string,
  amount: string,
  currency: string,
  category: ExpenseCategory,
  paid: boolean,
  note: string
};

export function expenseValuesOf(detail: PriceDetail | null, defaults: { category: ExpenseCategory, currency: string }): ExpenseValues {
  return detail
    ? {
      amount: String(detail.fields.amount),
      category: defaults.category,
      currency: detail.fields.currency,
      note: detail.fields.note ?? "",
      paid: detail.fields.paid === true,
      title: detail.fields.label ?? "",
    }
    : {
      amount: "", category: defaults.category, currency: defaults.currency, note: "", paid: false, title: "",
    };
}

export type ExpenseProblem = "titleRequired" | "amountInvalid" | "currencyInvalid";

/** `attached`: the cost belongs to a record, whose name is its title; its own label is then optional. */
export function expenseProblem(values: ExpenseValues, attached: boolean): ExpenseProblem | null {
  if (!attached && !values.title.trim()) {
    return "titleRequired";
  }

  if (Number.isNaN(parseAmount(values.amount))) {
    return "amountInvalid";
  }

  return CURRENCY.test(values.currency.trim().toUpperCase()) ? null : "currencyInvalid";
}

const withVersion = (version: number | undefined) => (version === undefined ? {} : { expectedVersion: version });

/** Creates the expense (for the trip itself), or replaces an existing one where it is. */
export function expenseChanges({
  detail, id, sortOrder, values, version,
}: { detail: PriceDetail | null, id: string, values: ExpenseValues, sortOrder: number, version?: number }): TripChange[] {
  const title = values.title.trim().slice(0, TEXT_LIMITS.label);
  const note = values.note.trim().slice(0, TEXT_LIMITS.long);
  const fields = {
    category: "price" as const,
    fields: {
      amount: parseAmount(values.amount),
      currency: values.currency.trim().toUpperCase(),
      expenseCategory: values.category,
      ...(title ? { label: title } : {}),
      ...(note ? { note } : {}),
      ...(values.paid ? { paid: true } : {}),
    },
    sortOrder,
    ...(detail?.target ? { [TARGET_KEYS[detail.target.type]]: detail.target.id } : {}),
  };

  return [detail
    ? {
      entity: "privateDetail", fields, id: detail.id, op: "update", ...withVersion(version),
    } as TripChange
    : {
      entity: "privateDetail", fields, id, op: "create",
    } as TripChange];
}

export type BudgetSettingsValues = {
  baseCurrency: string,
  /** One text per other currency in use: how much home currency one unit is worth. */
  rates: Record<string, string>
};

export function budgetSettingsValuesOf(settings: SettingsDetail | null, baseCurrency: string | null, foreignCurrencies: readonly string[]): BudgetSettingsValues {
  return {
    baseCurrency: settings?.fields.baseCurrency ?? baseCurrency ?? "",
    rates: Object.fromEntries(foreignCurrencies.map((currency) => [currency, settings?.fields.rates[currency] === undefined ? "" : String(settings.fields.rates[currency])])),
  };
}

export type BudgetSettingsProblem = "currencyInvalid" | "rateInvalid";

/** A rate may be left empty (that currency's costs then stay out of the total); a typed one must be a positive number. */
export function budgetSettingsProblem(values: BudgetSettingsValues): BudgetSettingsProblem | null {
  if (!CURRENCY.test(values.baseCurrency.trim().toUpperCase())) {
    return "currencyInvalid";
  }

  return Object.values(values.rates).some((rate) => rate.trim() && !(parseAmount(rate) > 0)) ? "rateInvalid" : null;
}

export function budgetSettingsChanges({
  id, settings, sortOrder, values, version,
}: { settings: SettingsDetail | null, id: string, values: BudgetSettingsValues, sortOrder: number, version?: number }): TripChange[] {
  const baseCurrency = values.baseCurrency.trim().toUpperCase();
  const fields = {
    category: "budget_settings" as const,
    fields: {
      baseCurrency,
      rates: Object.fromEntries(Object.entries(values.rates)
        .filter(([currency, rate]) => currency !== baseCurrency && rate.trim())
        .map(([currency, rate]) => [currency, parseAmount(rate)])),
    },
    sortOrder,
  };

  return [settings
    ? {
      entity: "privateDetail", fields, id: settings.id, op: "update", ...withVersion(version),
    } as TripChange
    : {
      entity: "privateDetail", fields, id, op: "create",
    } as TripChange];
}
