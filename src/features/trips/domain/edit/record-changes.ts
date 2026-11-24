import { diffFields, normalize } from "./diff-fields";

import type { TripChange } from "../../schema/trip-changes";

export type LinkValue = { label: string, url: string };

/** Links with an address, trimmed; a label only when given. Rows without an address are dropped. */
export function cleanLinks(links: LinkValue[]) {
  return links
    .filter((link) => link.url.trim())
    .map((link) => ({ url: link.url.trim(), ...(link.label.trim() ? { label: link.label.trim() } : {}) }));
}

/** True when a link row has an address that isn't http(s). */
export function hasInvalidLink(links: LinkValue[]): boolean {
  return links.some((link) => link.url.trim() !== "" && !isHttpUrl(link.url));
}

export function isHttpUrl(value: string): boolean {
  return /^https?:\/\/\S+$/.test(value.trim());
}

/** An https address, as resources and Google Maps links need. */
export function isHttpsUrl(value: string): boolean {
  return /^https:\/\/\S+$/.test(value.trim());
}

/**
 * Every id in `ids` gets its index as sort order. Lists whose order is unique
 * in the database are renumbered whenever something is added or moved, since
 * deletes leave gaps; the database checks the order when the change set ends.
 */
export function renumberChanges(entity: TripChange["entity"], ids: string[]): TripChange[] {
  return ids.map((id, index) => ({
    entity, fields: { sortOrder: index }, id, op: "update",
  }) as TripChange);
}

/**
 * The link changes that turn an ordered set of links from `before` into
 * `after`: removed ids are unlinked; when anything changed, every remaining
 * id is linked at its new position (re-linking re-orders).
 */
export function orderedLinkChanges(
  before: string[],
  after: string[],
  { link, unlink }: { link: (id: string, sortOrder: number) => TripChange, unlink: (id: string) => TripChange },
): TripChange[] {
  if (before.length === after.length && before.every((id, index) => after[index] === id)) {
    return [];
  }

  return [
    ...before.filter((id) => !after.includes(id)).map(unlink),
    ...after.map((id, sortOrder) => link(id, sortOrder)),
  ];
}

type FieldValues = Record<string, unknown>;

type RecordChangeInput = {
  entity: TripChange["entity"],
  id: string,
  /** The record's fields as loaded; null creates it. */
  before: FieldValues | null,
  after: FieldValues,
  /** A new record's position (required on create). */
  sortOrder?: number,
  version?: number
};

/**
 * The create or update of one record from its form fields (named as in the
 * change set). A create sends only fields that are set; an update sends only
 * what changed, `null` for a cleared field, and `[]` for a cleared list
 * (lists are never null). Nothing when nothing changed.
 */
export function recordChange({
  after, before, entity, id, sortOrder = 0, version,
}: RecordChangeInput): TripChange[] {
  if (!before) {
    const fields = Object.fromEntries(Object.entries(after)
      .map(([key, value]) => [key, Array.isArray(value) ? value : normalize(value)])
      .filter(([, value]) => value !== undefined));

    return [{
      entity, fields: { ...fields, sortOrder }, id, op: "create",
    } as TripChange];
  }

  const fields = diffFields(before, after) as FieldValues;

  for (const key of Object.keys(fields)) {
    if (fields[key] === null && Array.isArray(after[key])) {
      fields[key] = [];
    }
  }

  if (Object.keys(fields).length === 0) {
    return [];
  }

  return [{
    entity, fields, id, op: "update", ...(version === undefined ? {} : { expectedVersion: version }),
  } as TripChange];
}

/** Deletes one record, checked against its version when known. */
export function deleteChange(entity: TripChange["entity"], id: string, version: number | undefined): TripChange {
  return {
    entity, id, op: "delete", ...(version === undefined ? {} : { expectedVersion: version }),
  } as TripChange;
}
