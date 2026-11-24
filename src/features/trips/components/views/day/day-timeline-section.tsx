"use client";

import {
  ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useText } from "@/hooks/use-text";

import { timelineRows } from "../../../domain/day-detail";
import { reorderChanges } from "../../../domain/edit/item-changes";
import { moveInList } from "../../edit/fields";
import { useSaveTripChanges } from "../../edit/use-save-trip-changes";

import { DayTimeline, hasFadeableEntries } from "./day-timeline";
import { useMustSeeHighlight } from "./use-must-see-highlight";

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
 * button ends the list; a move saves the day's new order at once.
 */
export function DayTimelineSection({ detail, onEditItem, onEditNote }: DayTimelineSectionProps) {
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
      {onEditItem
        ? <EditableTimeline detail={detail} highlightMustSees={fadeable && highlight} onEditItem={onEditItem} onEditNote={onEditNote} />
        : <DayTimeline highlightMustSees={fadeable && highlight} rows={rows} />}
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
      <Button
        iconOnly
        aria-label={tItem("moveUp", { title: titleOf(itemId) })}
        color="secondary"
        disabled={index === 0 || saver.isSaving}
        variant="ghost"
        onClick={() => move(index, index - 1)}
      >
        <ArrowUpIcon aria-hidden="true" />
      </Button>
      <Button
        iconOnly
        aria-label={tItem("moveDown", { title: titleOf(itemId) })}
        color="secondary"
        disabled={index === count - 1 || saver.isSaving}
        variant="ghost"
        onClick={() => move(index, index + 1)}
      >
        <ArrowDownIcon aria-hidden="true" />
      </Button>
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
