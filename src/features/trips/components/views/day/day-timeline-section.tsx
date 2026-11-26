"use client";

import { LocateFixedIcon, PencilIcon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useText } from "@/hooks/use-text";

import { timelineRows } from "../../../domain/day-detail";
import { reorderChanges } from "../../../domain/edit/item-changes";
import { MoveButtons, moveInList } from "../../edit/fields";
import { useSaveTripChanges } from "../../edit/use-save-trip-changes";

import { DayTimeline, hasFadeableEntries } from "./day-timeline";
import { useMustSeeHighlight } from "./use-must-see-highlight";
import { jumpToEntry, useNowAndNext } from "./use-now-next";

import type { DayDetail } from "../../../domain/day-detail";

type DayTimelineSectionProps = {
  detail: DayDetail,
  /** Plan editors: opens an entry's sheet (null adds a new entry). Without it the timeline is read-only. */
  onEditItem?: (itemId: string | null) => void,
  /** Plan editors: opens a note on an entry. */
  onEditNote?: (noteId: string) => void
};

/**
 * A day's timeline with the "Highlight must-sees" switch, shown when the day
 * has flexible or optional entries to fade (remembered in this browser). For
 * Plan editors each entry gets Edit, Earlier and Later, and an "Add entry"
 * button ends the list; a move saves the day's new order at once. On today's
 * day in Travel, the entries on now and next are marked, with "Jump to now"
 * (or "Jump to next" when nothing is under way) beside the switch.
 */
export function DayTimelineSection({ detail, onEditItem, onEditNote }: DayTimelineSectionProps) {
  const t = useText("trips.trip.day");
  const rows = timelineRows(detail);
  const [highlight, setHighlight] = useMustSeeHighlight();
  const fadeable = hasFadeableEntries(rows);
  const marks = useNowAndNext(detail, rows);
  const jumpKey = marks?.now ?? marks?.next ?? null;

  return (
    <div className="flex flex-col gap-3">
      {(fadeable || jumpKey) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {jumpKey && (
            <Button color="secondary" size="sm" variant="outline" onClick={() => jumpToEntry(jumpKey)}>
              <LocateFixedIcon aria-hidden="true" />
              {marks?.now ? t("nowNext.jumpToNow") : t("nowNext.jumpToNext")}
            </Button>
          )}
          {fadeable && (
            <Switch
              checked={highlight}
              classNames={{ label: "text-sm font-normal text-muted-foreground", wrapper: "ms-auto items-center" }}
              color="brand"
              label={t("highlightMustSees")}
              size="sm"
              onCheckedChange={setHighlight}
            />
          )}
        </div>
      )}
      {onEditItem
        ? <EditableTimeline detail={detail} highlightMustSees={fadeable && highlight} onEditItem={onEditItem} onEditNote={onEditNote} />
        : <DayTimeline highlightMustSees={fadeable && highlight} marks={marks} rows={rows} />}
    </div>
  );
}

/** The timeline with Edit, Earlier and Later on each entry and "Add entry" at the end (Plan editors). */
function EditableTimeline({
  detail, highlightMustSees, onEditItem, onEditNote,
}: { detail: DayDetail, highlightMustSees: boolean, onEditItem: (itemId: string | null) => void, onEditNote?: (noteId: string) => void }) {
  const tItem = useText("trips.edit.item");
  const rows = timelineRows(detail);
  const saver = useSaveTripChanges();
  const ids = detail.section.items.map((item) => item.id);
  const titleOf = (id: string) => detail.section.items.find((item) => item.id === id)?.title ?? "";

  const move = (from: number, to: number) => {
    void saver.save(reorderChanges(moveInList(ids, from, to)), { wholeTrip: true });
  };

  const controlsFor = (itemId: string, index: number, count: number) => (
    <>
      <MoveButtons
        disabled={saver.isSaving}
        downLabel={tItem("moveDown", { title: titleOf(itemId) })}
        index={index}
        length={count}
        upLabel={tItem("moveUp", { title: titleOf(itemId) })}
        onMove={move}
      />
      <Button iconOnly aria-label={tItem("edit", { title: titleOf(itemId) })} color="secondary" variant="ghost" onClick={() => onEditItem(itemId)}>
        <PencilIcon aria-hidden="true" />
      </Button>
    </>
  );

  return (
    <>
      {saver.error && (
        <p className="rounded-xl border border-callout-alert-border bg-callout-alert px-3 py-2 text-sm" role="alert">
          {saver.error.kind === "conflict" ? tItem("moveConflict") : tItem("moveFailed")}
        </p>
      )}
      <DayTimeline controlsFor={controlsFor} highlightMustSees={highlightMustSees} rows={rows} onEditNote={onEditNote} />
      <Button className="self-start" color="secondary" size="sm" variant="outline" onClick={() => onEditItem(null)}>
        <PlusIcon aria-hidden="true" />
        {tItem("add")}
      </Button>
    </>
  );
}
