import type { PrivateDetailTarget, TripChange } from "../../schema/trip-changes";
import type { TripSensitive } from "../../schema/trip-document";

/**
 * Private details (price, booking reference, personal detail, private note)
 * attached to one record, or trip-wide. Workspace members and Full trip
 * viewers only; never shared. Edited as a list inside the record's sheet.
 */

export type PrivateCategory = TripSensitive["category"];

export const PRIVATE_CATEGORIES: readonly PrivateCategory[] = ["booking_reference", "price", "personal", "private_note"];

/** What a private detail belongs to; null is trip-wide. */
export type PrivateTarget = { type: NonNullable<TripSensitive["target"]>["type"], id: string } | null;

const TARGET_KEYS: Record<NonNullable<PrivateTarget>["type"], PrivateDetailTarget> = {
  accommodation: "accommodationId",
  bookingItem: "bookingItemId",
  carRental: "carRentalId",
  drivingPlan: "drivingPlanId",
  item: "itemId",
  place: "placeId",
  section: "sectionId",
};

/** One private detail as form values: every category's fields as text. */
export type PrivateDetailValues = {
  id: string,
  category: PrivateCategory,
  amount: string,
  currency: string,
  label: string,
  note: string,
  reference: string,
  provider: string,
  value: string,
  text: string
};

export function newPrivateDetail(category: PrivateCategory, currency = ""): PrivateDetailValues {
  return {
    amount: "", category, currency, id: crypto.randomUUID(), label: "", note: "", provider: "", reference: "", text: "", value: "",
  };
}

function isFor(detail: TripSensitive, target: PrivateTarget): boolean {
  return target ? detail.target?.type === target.type && detail.target.id === target.id : !detail.target;
}

/** The details that belong to `target`, in stored order. */
export function privateDetailsFor(all: readonly TripSensitive[], target: PrivateTarget): TripSensitive[] {
  return all.filter((detail) => isFor(detail, target));
}

export function privateDetailValuesOf(detail: TripSensitive): PrivateDetailValues {
  const values: PrivateDetailValues = {
    amount: "", category: detail.category, currency: "", id: detail.id, label: "", note: "", provider: "", reference: "", text: "", value: "",
  };
  const fields = detail.fields as Record<string, unknown>;

  for (const key of Object.keys(values) as (keyof PrivateDetailValues)[]) {
    if (key !== "id" && key !== "category" && fields[key] !== undefined) {
      values[key] = String(fields[key]) as never;
    }
  }

  return values;
}

/** "12,50" or "12.50" → 12.5; NaN when not a non-negative number. */
function parseAmount(amount: string): number {
  const normalized = amount.trim().replace(/\s/g, "").replace(",", ".");

  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

export type PrivateDetailProblem = "amountInvalid" | "currencyInvalid" | "referenceRequired" | "labelRequired" | "valueRequired" | "textRequired";

export function privateDetailProblem(detail: PrivateDetailValues): PrivateDetailProblem | null {
  switch (detail.category) {
    case "price": {
      if (Number.isNaN(parseAmount(detail.amount))) {
        return "amountInvalid";
      }

      return /^[A-Z]{3}$/.test(detail.currency.trim().toUpperCase()) ? null : "currencyInvalid";
    }
    case "booking_reference": {
      return detail.reference.trim() ? null : "referenceRequired";
    }
    case "personal": {
      if (!detail.label.trim()) {
        return "labelRequired";
      }

      return detail.value.trim() ? null : "valueRequired";
    }
    default: {
      return detail.text.trim() ? null : "textRequired";
    }
  }
}

/** The first detail with a problem, for the sheet's validation. */
export function privateDetailsProblem(details: PrivateDetailValues[]): PrivateDetailProblem | null {
  for (const detail of details) {
    const problem = privateDetailProblem(detail);

    if (problem) {
      return problem;
    }
  }

  return null;
}

const optional = (value: string) => (value.trim() ? value.trim() : undefined);

/** The stored fields of one detail (its category's fields only, empty ones left out). */
export function privateFields(detail: PrivateDetailValues): Record<string, unknown> {
  const fields: Record<string, unknown> = (() => {
    switch (detail.category) {
      case "price": {
        return {
          amount: parseAmount(detail.amount), currency: detail.currency.trim().toUpperCase(), label: optional(detail.label), note: optional(detail.note),
        };
      }
      case "booking_reference": {
        return { note: optional(detail.note), provider: optional(detail.provider), reference: detail.reference.trim() };
      }
      case "personal": {
        return { label: detail.label.trim(), value: detail.value.trim() };
      }
      default: {
        return { text: detail.text.trim() };
      }
    }
  })();

  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

/**
 * The changes that turn a target's details from `before` into `after`:
 * removed ones are deleted; new ones created; changed or moved ones
 * replaced whole (a private detail update carries every field).
 */
export function privateDetailChanges({
  after, before, target, versionOf,
}: { target: PrivateTarget, before: PrivateDetailValues[], after: PrivateDetailValues[], versionOf: (id: string) => number | undefined }): TripChange[] {
  const targetField = target ? { [TARGET_KEYS[target.type]]: target.id } : {};
  const beforeById = new Map(before.map((detail, index) => [detail.id, { detail, index }]));
  const keep = new Set(after.map((detail) => detail.id));
  const withVersion = (id: string) => {
    const version = versionOf(id);

    return version === undefined ? {} : { expectedVersion: version };
  };

  return [
    ...before.filter((detail) => !keep.has(detail.id))
      .map((detail) => ({
        entity: "privateDetail", id: detail.id, op: "delete", ...withVersion(detail.id),
      }) as TripChange),
    ...after.flatMap((detail, index): TripChange[] => {
      const fields = {
        category: detail.category, fields: privateFields(detail), sortOrder: index, ...targetField,
      };
      const previous = beforeById.get(detail.id);

      if (!previous) {
        return [{
          entity: "privateDetail", fields, id: detail.id, op: "create",
        } as TripChange];
      }

      const unchanged = previous.index === index && previous.detail.category === detail.category
        && JSON.stringify(privateFields(previous.detail)) === JSON.stringify(privateFields(detail));

      return unchanged
        ? []
        : [{
          entity: "privateDetail", fields, id: detail.id, op: "update", ...withVersion(detail.id),
        } as TripChange];
    }),
  ];
}
