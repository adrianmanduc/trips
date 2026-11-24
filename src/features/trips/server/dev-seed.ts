import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { addDays, daysBetween } from "@/utils/calendar-dates";

import { richTripDocument } from "../fixtures/rich-trip";

import { createTripsRepository } from "./repository";
import { createTripService } from "./use-cases";

import type { MemberViewer } from "@/features/access/viewer";
import type { createAdminClient } from "@/lib/supabase/admin";

const DATE = /^(\d{4}-\d{2}-\d{2})/;

/**
 * An optional, git-ignored trip file for local development (e.g. a real trip
 * with prices, booking references and personal details left out). When it
 * exists, the dev workspace is seeded with it instead of the synthetic trip.
 */
const LOCAL_TRIP_FILE = path.join(process.cwd(), "src", "features", "trips", "server", "dev-trip.local.json");

/** Which day of the in-progress copy is today. */
const TODAY_DAY = { local: 5, synthetic: 2 };

/** Moves every calendar date in a document by `days`, keeping any time after it. */
function shiftDates(value: unknown, days: number): unknown {
  if (typeof value === "string") {
    const match = DATE.exec(value);
    return match ? `${addDays(match[1], days)}${value.slice(match[1].length)}` : value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => shiftDates(item, days));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shiftDates(item, days)]));
  }

  return value;
}

type SeedDocument = { title?: string, sections?: { date?: string }[] };

/**
 * The two trips a dev workspace gets: the trip as planned, and a copy moved
 * so one of its days is today ("…, in progress"). Uses the local trip file's
 * text when given, else the synthetic test trip.
 */
export function devSeedDocuments(localTripText: string | null, today: string): string[] {
  const source = (localTripText ? JSON.parse(localTripText) : richTripDocument) as SeedDocument;
  const todayDay = localTripText ? TODAY_DAY.local : TODAY_DAY.synthetic;
  const firstDay = source.sections?.find((section) => section.date)?.date;
  const offset = firstDay ? daysBetween(firstDay, today) - (todayDay - 1) : 0;
  const inProgress = { ...(shiftDates(source, offset) as SeedDocument), title: `${source.title ?? "Trip"}, in progress` };

  return [JSON.stringify(source), JSON.stringify(inProgress)];
}

async function readLocalTrip(): Promise<string | null> {
  try {
    return await readFile(LOCAL_TRIP_FILE, "utf8");
  } catch {
    return null;
  }
}

/**
 * Gives an empty dev workspace its trips (see `devSeedDocuments`). Never runs
 * for a workspace that already has trips unless `reseed` is set, which first
 * deletes that workspace's trips. Callers must already have checked
 * `canUseDevSignIn` (development, local Supabase only).
 */
export async function seedDevTrips(admin: ReturnType<typeof createAdminClient>, viewer: MemberViewer, { reseed = false } = {}) {
  const service = createTripService({ repository: createTripsRepository(admin, viewer.workspaceId) });
  const existing = await service.listTrips(viewer);

  if (existing.length > 0 && !reseed) {
    return;
  }

  for (const trip of existing) {
    await service.deleteTrip(viewer, trip.id, trip.revision);
  }

  const today = new Date().toISOString().slice(0, 10);

  for (const document of devSeedDocuments(await readLocalTrip(), today)) {
    await service.confirmImport(viewer, document, crypto.randomUUID());
  }
}
