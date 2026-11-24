import "server-only";

import { addDays, daysBetween } from "@/utils/calendar-dates";

import { richTripDocument } from "../fixtures/rich-trip";

import { createTripsRepository } from "./repository";
import { createTripService } from "./use-cases";

import type { MemberViewer } from "@/features/access/viewer";
import type { createAdminClient } from "@/lib/supabase/admin";

const DATE = /^(\d{4}-\d{2}-\d{2})/;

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

/**
 * Gives an empty dev workspace two synthetic trips: the rich test fixture as
 * planned (2030), and a copy moved so its second day is today, to see the
 * trip in progress. Never runs for a workspace that already has trips.
 */
export async function seedDevTrips(admin: ReturnType<typeof createAdminClient>, viewer: MemberViewer) {
  const service = createTripService({ repository: createTripsRepository(admin, viewer.workspaceId) });

  if ((await service.listTrips(viewer)).length > 0) {
    return;
  }

  const firstDay = richTripDocument.sections?.find((section) => section.date)?.date;
  const today = new Date().toISOString().slice(0, 10);
  // The first dated day becomes yesterday, so day 2 is today.
  const offset = firstDay ? daysBetween(firstDay, today) - 1 : 0;
  const now = { ...(shiftDates(richTripDocument, offset) as typeof richTripDocument), title: "Coast and Lakes, in progress" };

  await service.confirmImport(viewer, JSON.stringify(richTripDocument), crypto.randomUUID());
  await service.confirmImport(viewer, JSON.stringify(now), crypto.randomUUID());
}
