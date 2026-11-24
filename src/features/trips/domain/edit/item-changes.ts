import { diffFields } from "./diff-fields";

import type { TripChange } from "../../schema/trip-changes";
import type { TripItem } from "../../schema/trip-document";

/** An entry's form values: every field as a plain string (or list), "" for not set. */
export type ItemValues = {
  sectionId: string,
  type: TripItem["type"],
  title: string,
  timeLabel: string,
  description: string,
  priority: string,
  location: string,
  googlePlaceId: string,
  links: { label: string, url: string }[],
  accommodationId: string,
  drivingPlanId: string,
  startDate: string,
  startTime: string,
  startTimeZone: string,
  endDate: string,
  endTime: string,
  endTimeZone: string,
  /** One venue, or a meal slot's options, in order. */
  placeIds: string[]
};

type ItemLike = Omit<TripItem, "state"> & { state?: TripItem["state"] };

export function itemValuesOf(item: ItemLike | null, sectionId: string): ItemValues {
  return {
    accommodationId: item?.accommodationId ?? "",
    description: item?.description ?? "",
    drivingPlanId: item?.drivingPlanId ?? "",
    endDate: item?.end?.date ?? "",
    endTime: item?.end?.time ?? "",
    endTimeZone: item?.end?.timeZone ?? "",
    googlePlaceId: item?.googlePlaceId ?? "",
    links: (item?.links ?? []).map((link) => ({ label: link.label ?? "", url: link.url })),
    location: item?.location ?? "",
    placeIds: item?.placeIds ?? [],
    priority: item?.priority ?? "",
    sectionId,
    startDate: item?.start?.date ?? "",
    startTime: item?.start?.time ?? "",
    startTimeZone: item?.start?.timeZone ?? "",
    timeLabel: item?.timeLabel ?? "",
    title: item?.title ?? "",
    type: item?.type ?? "activity",
  };
}

/** A field error code, or null when the entry can be saved. */
export function itemProblem(values: ItemValues): "titleRequired" | "linkInvalid" | "endWithoutStart" | null {
  if (!values.title.trim()) {
    return "titleRequired";
  }

  if (values.links.some((link) => link.url.trim() && !/^https?:\/\/\S+$/.test(link.url.trim()))) {
    return "linkInvalid";
  }

  return (values.endDate || values.endTime) && !values.startDate && !values.startTime ? "endWithoutStart" : null;
}

/** Links with a URL, trimmed; a label only when given. */
function cleanLinks(links: ItemValues["links"]) {
  return links
    .filter((link) => link.url.trim())
    .map((link) => ({ url: link.url.trim(), ...(link.label.trim() ? { label: link.label.trim() } : {}) }));
}

/** The item columns from form values; lists and places are handled separately. */
function scalarFields(values: ItemValues) {
  const { links: _links, placeIds: _placeIds, ...rest } = values;

  return rest;
}

/** Link changes that turn an entry's places from `before` into `after` (re-linking re-orders). */
export function itemPlaceChanges(itemId: string, before: string[], after: string[]): TripChange[] {
  if (before.length === after.length && before.every((id, index) => after[index] === id)) {
    return [];
  }

  return [
    ...before.filter((id) => !after.includes(id))
      .map((placeId) => ({ entity: "itemPlace", itemId, op: "unlink", placeId }) as TripChange),
    ...after.map((placeId, sortOrder) => ({
      entity: "itemPlace", itemId, op: "link", placeId, sortOrder
    }) as TripChange),
  ];
}

type SaveItemInput = {
  /** The entry being edited, or null for a new one. */
  item: ItemLike | null,
  /** The day the entry was on when the sheet opened (ignored for a new entry). */
  originalSectionId: string,
  id: string,
  values: ItemValues,
  version?: number,
  /**
   * The other entries of the day the entry ends up on, in order. A new entry,
   * or one moved to another day, goes after them, and they are renumbered in
   * the same change set (deletes leave gaps, so "after the last" is only safe
   * on a freshly numbered list). Such saves must check the trip's revision.
   */
  targetItemIds: string[]
};

/** True when saving these values renumbers a day (a new entry, or a move), so the save checks the trip's revision. */
export function itemSaveRenumbers(item: ItemLike | null, originalSectionId: string, values: ItemValues): boolean {
  return !item || values.sectionId !== originalSectionId;
}

/** The changes that create or update an entry, its links and its places. */
export function itemChanges({
  id, item, originalSectionId, targetItemIds, values, version,
}: SaveItemInput): TripChange[] {
  const sortOrderInTarget = targetItemIds.length;
  const links = cleanLinks(values.links);

  if (!item) {
    const fields = Object.fromEntries(Object.entries(scalarFields(values)).filter(([, value]) => value !== "")) as Record<string, unknown>;

    return [
      ...reorderChanges(targetItemIds),
      {
        entity: "item",
        fields: {
          ...fields, links, sortOrder: sortOrderInTarget, title: values.title.trim(),
        },
        id,
        op: "create",
      } as TripChange,
      ...itemPlaceChanges(id, [], values.placeIds),
    ];
  }

  const before = itemValuesOf(item, originalSectionId);
  const fields: Record<string, unknown> = diffFields(scalarFields(before), scalarFields(values));

  // Moving to another day puts the entry after that day's last one.
  if ("sectionId" in fields) {
    fields.sortOrder = sortOrderInTarget;
  }

  if (JSON.stringify(cleanLinks(before.links)) !== JSON.stringify(links)) {
    fields.links = links;
  }

  return [
    ...("sectionId" in fields ? reorderChanges(targetItemIds) : []),
    ...(Object.keys(fields).length > 0
      ? [{
        entity: "item", fields, id, op: "update", ...(version === undefined ? {} : { expectedVersion: version }),
      } as TripChange]
      : []),
    ...itemPlaceChanges(id, item.placeIds, values.placeIds),
  ];
}

/**
 * The updates that put a day's entries in a new order: every entry gets its
 * new index as sort order, so stored gaps from earlier moves can never clash.
 * Saved as one change set at the trip's revision (the database checks order
 * uniqueness at the end), so a concurrent edit is refused rather than mixed.
 */
export function reorderChanges(nextIds: string[]): TripChange[] {
  return nextIds.map((id, index) => ({ entity: "item", fields: { sortOrder: index }, id, op: "update" }) as TripChange);
}
