import { TRIP_SCHEMA_VERSION } from "../schema/trip-document";

/**
 * Versioning of the Trip JSON format.
 *
 * Every document carries `schemaVersion`. The app reads the current version
 * and every older one; it never reads a newer one (a file from a newer TRIPS
 * may hold fields this build would silently drop).
 *
 * To change the format:
 * 1. Bump `TRIP_SCHEMA_VERSION` in `schema/trip-document.ts` and change the
 *    schema to the new shape.
 * 2. Add one step to `TRIP_DOCUMENT_UPGRADES` that turns a document of the
 *    previous version into the new one (raw JSON in, raw JSON out, no
 *    validation: the full schema runs after the last step).
 * 3. Keep a fixture of the old version and a test that it imports.
 * 4. Run `pnpm schema:generate` so the published JSON Schema matches.
 *
 * Steps are never edited or removed once released: old files on people's
 * phones still need them.
 */

type RawDocument = Record<string, unknown>;

export type TripDocumentUpgrade = {
  /** The version this step reads; it writes `from + 1`. */
  from: number,
  upgrade: (document: RawDocument) => RawDocument
};

/**
 * v2 → v3: a day's `weatherPlaceId: x` becomes `weatherPlaceIds: [x]`, and a
 * day without one gets `[]`. v2 never had `weatherPlaceIds`, so a stray value
 * is replaced, not trusted. Malformed sections are left for the schema to report.
 */
function upgradeWeatherPlaces(document: RawDocument): RawDocument {
  if (!Array.isArray(document.sections)) {
    return document;
  }

  return {
    ...document,
    sections: document.sections.map((section: unknown) => {
      if (!section || typeof section !== "object" || Array.isArray(section)) {
        return section;
      }

      const { weatherPlaceId, ...rest } = section as RawDocument;

      return { ...rest, weatherPlaceIds: weatherPlaceId === undefined ? [] : [weatherPlaceId] };
    }),
  };
}

/**
 * v3 → v4: a trip with driving plans is taken to rent a car; no trip has
 * rentals yet. v3 never had `rentsCar` or `carRentals`, so stray values are
 * replaced, not trusted.
 */
function upgradeCarRentals(document: RawDocument): RawDocument {
  const drivingPlans = document.drivingPlans;

  return {
    ...document,
    carRentals: [],
    rentsCar: Array.isArray(drivingPlans) && drivingPlans.length > 0,
  };
}

/** One step per released version change, oldest first. */
export const TRIP_DOCUMENT_UPGRADES: readonly TripDocumentUpgrade[] = [
  // v2 added `countries` (the countries a trip visits). v1 trips name none.
  { from: 1, upgrade: (document) => ({ ...document, countries: [] }) },
  // v3 replaced a day's one `weatherPlaceId` with ordered `weatherPlaceIds`.
  { from: 2, upgrade: upgradeWeatherPlaces },
  // v4 added `rentsCar`, `carRentals` and an item's `googlePlaceId`.
  { from: 3, upgrade: upgradeCarRentals },
  // v5 added the budget: a price's optional `expenseCategory` and `paid`, and the `budget_settings` private
  // detail. All optional, so a v4 document is already a v5 one.
  { from: 4, upgrade: (document) => document },
  // v6 added a day's optional `timeZone`. A v5 document is already a v6 one.
  { from: 5, upgrade: (document) => document },
];

export type UpgradeResult =
  | { ok: true, document: RawDocument, upgradedFrom: number | null }
  | { ok: false, code: "missing_version" | "unsupported_version" | "newer_version" };

/**
 * Brings a parsed JSON document to the current version, step by step.
 * `upgradedFrom` is the file's version when anything changed, otherwise null.
 */
export function upgradeTripDocument(
  document: RawDocument,
  { current = TRIP_SCHEMA_VERSION, upgrades = TRIP_DOCUMENT_UPGRADES }: { current?: number, upgrades?: readonly TripDocumentUpgrade[] } = {},
): UpgradeResult {
  if (!("schemaVersion" in document)) {
    return { code: "missing_version", ok: false };
  }

  const version = document.schemaVersion;

  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { code: "unsupported_version", ok: false };
  }

  if (version > current) {
    return { code: "newer_version", ok: false };
  }

  let upgraded = document;

  for (let from = version; from < current; from += 1) {
    const step = upgrades.find((candidate) => candidate.from === from);

    // A gap in the chain is a bug in this build, not in the file.
    if (!step) {
      return { code: "unsupported_version", ok: false };
    }

    upgraded = { ...step.upgrade(upgraded), schemaVersion: from + 1 };
  }

  return { document: upgraded, ok: true, upgradedFrom: version === current ? null : version };
}
