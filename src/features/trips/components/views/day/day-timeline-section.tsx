"use client";

import { Switch } from "@/components/ui/switch";
import { useText } from "@/hooks/use-text";

import { timelineRows } from "../../../domain/day-detail";

import { DayTimeline, hasFadeableEntries } from "./day-timeline";
import { useMustSeeHighlight } from "./use-must-see-highlight";

import type { DayDetail } from "../../../domain/day-detail";

/**
 * A day's timeline with the "Highlight must-sees" switch, shown when the day
 * has flexible or optional entries to fade. The choice is remembered in this
 * browser for every day.
 */
export function DayTimelineSection({ detail }: { detail: DayDetail }) {
  const t = useText("trips.trip.day");
  const rows = timelineRows(detail);
  const [highlight, setHighlight] = useMustSeeHighlight();
  const fadeable = hasFadeableEntries(rows);

  return (
    <div className="flex flex-col gap-3">
      {fadeable && (
        <Switch
          checked={highlight}
          classNames={{ label: "text-sm font-normal text-muted-foreground", wrapper: "items-center self-end" }}
          color="brand"
          label={t("highlightMustSees")}
          size="sm"
          onCheckedChange={setHighlight}
        />
      )}
      <DayTimeline highlightMustSees={fadeable && highlight} rows={rows} />
    </div>
  );
}
