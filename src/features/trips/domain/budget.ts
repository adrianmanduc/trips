import type { ExpenseCategory, TripDocument, TripSensitive } from "../schema/trip-document";

/**
 * The trip's budget: every cost the trip records (its `price` private
 * details, whatever they are attached to), grouped and totalled in one home
 * currency. Pure: the page only renders what this returns.
 *
 * Costs are private details, so only viewers who hold them have a budget:
 * workspace members and Full trip viewers.
 */

type PriceDetail = Extract<TripSensitive, { category: "price" }>;
type SettingsDetail = Extract<TripSensitive, { category: "budget_settings" }>;

/** The order groups are listed in. */
export const EXPENSE_CATEGORIES = [
  "flights", "accommodation", "car_rental", "experiences", "food", "transport", "other",
] as const satisfies readonly ExpenseCategory[];

export type BudgetEntry = {
  /** The private detail's id. */
  id: string,
  /** What the cost is: the record it is attached to, else its own label. */
  title: string,
  /** The price's own label, when the title is the record's name. */
  detail?: string,
  note?: string,
  amount: number,
  currency: string,
  /** In the home currency; null when its currency has no rate yet. */
  converted: number | null,
  paid: boolean,
  category: ExpenseCategory,
  /** The record the cost is attached to; null for a cost of the trip itself. */
  target: NonNullable<TripSensitive["target"]> | null
};

export type BudgetGroup = {
  category: ExpenseCategory,
  entries: BudgetEntry[],
  /** The sum of the entries that could be converted. */
  subtotal: number
};

export type Budget = {
  /** The currency totals are in; null when costs are in several and none is chosen yet. */
  baseCurrency: string | null,
  /** The settings record, when the planner has saved one. */
  settings: SettingsDetail | null,
  /** Home-currency units for one unit of each other currency. */
  rates: Record<string, number>,
  groups: BudgetGroup[],
  total: number,
  paid: number,
  toPay: number,
  /** Currencies of costs other than the home one, in order of first use. */
  foreignCurrencies: string[],
  /** Those among them without a rate: their costs are in no total. */
  missingRates: string[],
  count: number
};

/** Cents are what a planner types and what a total is read to. */
const round = (value: number) => Math.round(value * 100) / 100;

const TARGET_CATEGORIES: Partial<Record<NonNullable<TripSensitive["target"]>["type"], ExpenseCategory>> = {
  accommodation: "accommodation",
  carRental: "car_rental",
};

/** The name of the record a cost is attached to, if it still exists. */
function targetName(trip: TripDocument, target: NonNullable<TripSensitive["target"]>): string | undefined {
  switch (target.type) {
    case "accommodation":
      return trip.accommodations.find((stay) => stay.id === target.id)?.name;
    case "carRental": {
      const rental = trip.carRentals.find((candidate) => candidate.id === target.id);

      return rental && [rental.company, rental.vehicle].filter(Boolean).join(" · ");
    }
    case "bookingItem":
      return trip.sections.flatMap((section) => section.bookings).find((booking) => booking.id === target.id)?.name;
    case "item":
      return trip.sections.flatMap((section) => section.items).find((item) => item.id === target.id)?.title;
    case "section":
      return trip.sections.find((section) => section.id === target.id)?.title;
    case "place":
      return trip.places.find((place) => place.id === target.id)?.name;
    default:
      return trip.drivingPlans.find((plan) => plan.id === target.id)?.title;
  }
}

/** The category a cost is listed under: its own, else the one its record implies. */
export function expenseCategoryOf(detail: PriceDetail): ExpenseCategory {
  return detail.fields.expenseCategory ?? (detail.target && TARGET_CATEGORIES[detail.target.type]) ?? "other";
}

export function getBudget(trip: Pick<TripDocument, "sensitive" | "accommodations" | "carRentals" | "sections" | "places" | "drivingPlans">): Budget {
  const prices = trip.sensitive.filter((detail): detail is PriceDetail => detail.category === "price");
  const settings = trip.sensitive.find((detail): detail is SettingsDetail => detail.category === "budget_settings") ?? null;
  const currencies = [...new Set(prices.map((price) => price.fields.currency))];
  // Costs in one currency need no settings to be totalled.
  const baseCurrency = settings?.fields.baseCurrency ?? (currencies.length === 1 ? currencies[0] : null);
  const rates = settings?.fields.rates ?? {};
  const foreignCurrencies = currencies.filter((currency) => currency !== baseCurrency);

  const entries = prices.map((price): BudgetEntry => {
    const { amount, currency, label, note } = price.fields;
    const name = price.target ? targetName(trip as TripDocument, price.target) : undefined;
    const rate = currency === baseCurrency ? 1 : rates[currency];

    return {
      amount,
      category: expenseCategoryOf(price),
      converted: baseCurrency && rate ? round(amount * rate) : null,
      currency,
      id: price.id,
      paid: price.fields.paid === true,
      target: price.target ?? null,
      title: name ?? label ?? "",
      ...(name && label ? { detail: label } : {}),
      ...(note ? { note } : {}),
    };
  });
  const sum = (list: BudgetEntry[]) => round(list.reduce((total, entry) => total + (entry.converted ?? 0), 0));
  const groups = EXPENSE_CATEGORIES
    .map((category) => {
      const inGroup = entries.filter((entry) => entry.category === category);

      return { category, entries: inGroup, subtotal: sum(inGroup) };
    })
    .filter((group) => group.entries.length > 0);

  return {
    baseCurrency,
    count: entries.length,
    foreignCurrencies,
    groups,
    missingRates: baseCurrency ? foreignCurrencies.filter((currency) => !rates[currency]) : foreignCurrencies,
    paid: sum(entries.filter((entry) => entry.paid)),
    rates,
    settings,
    toPay: sum(entries.filter((entry) => !entry.paid)),
    total: sum(entries),
  };
}

/** What the budget's list is narrowed to. */
export type BudgetFilter = {
  /** Words every shown cost must contain, in its title, label or note. */
  query: string,
  category: ExpenseCategory | null,
  status: "all" | "paid" | "toPay"
};

export const NO_BUDGET_FILTER: BudgetFilter = { category: null, query: "", status: "all" };

export type BudgetSort = "category" | "amount" | "name";

/** The entries the filter keeps, in the order given. */
export function filterEntries(entries: readonly BudgetEntry[], filter: BudgetFilter): BudgetEntry[] {
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean);

  return entries.filter((entry) => {
    const text = `${entry.title} ${entry.detail ?? ""} ${entry.note ?? ""}`.toLowerCase();

    return (filter.category === null || entry.category === filter.category)
      && (filter.status === "all" || entry.paid === (filter.status === "paid"))
      && words.every((word) => text.includes(word));
  });
}

/**
 * `amount`: dearest first, by the home-currency amount (costs without one
 * last). `name`: by title. `category` keeps the stored order: the page then
 * lists the entries under their categories.
 */
export function sortEntries(entries: readonly BudgetEntry[], sort: BudgetSort): BudgetEntry[] {
  if (sort === "amount") {
    return [...entries].sort((a, b) => (b.converted ?? -1) - (a.converted ?? -1));
  }

  return sort === "name" ? [...entries].sort((a, b) => a.title.localeCompare(b.title)) : [...entries];
}

/** The home-currency sum of the entries that have one. */
export function sumEntries(entries: readonly BudgetEntry[]): number {
  return round(entries.reduce((total, entry) => total + (entry.converted ?? 0), 0));
}
