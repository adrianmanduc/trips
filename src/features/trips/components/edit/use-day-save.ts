import { sectionUpdate } from "../../domain/edit/day-changes";

import { useRecordVersion } from "./use-save-trip-changes";

import type { TripSection } from "../../schema/trip-document";

/** What every day sheet receives: the day, and how to close the sheet. */
export type DaySheetProps = { section: TripSection, onClose: () => void };

/** Builds the day's update from changed fields, checked against the day's version. */
export function useDaySave(section: TripSection) {
  const versionOf = useRecordVersion();

  return (fields: Record<string, unknown>) => sectionUpdate(section.id, fields, versionOf(section.id));
}
