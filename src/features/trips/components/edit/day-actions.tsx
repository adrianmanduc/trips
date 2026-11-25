"use client";

import { CalendarPlusIcon, LoaderCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";
import { cn } from "@/utils/styles";

import { createChange, renumberChanges } from "../../domain/edit/record-changes";
import { useMemberTrip } from "../shell/trip-context";
import { NAV_ITEM_CLASS } from "../shell/trip-nav";

import { useSaveTripChanges } from "./use-save-trip-changes";

/**
 * Adds an undated day (ideas, a flexible day) after the last one and opens it.
 * Styled as one more row of the days list: its icon sits in a dashed circle
 * in the day badges' column.
 */
export function AddUndatedDayButton({ onDone }: { onDone?: () => void }) {
  const t = useText("trips.edit.day");
  const router = useRouter();
  const { layout, model, tripId } = useMemberTrip();
  const saver = useSaveTripChanges();

  const add = async () => {
    const id = crypto.randomUUID();
    // The new day goes last; the days are renumbered with it, since deleted days leave gaps.
    const { sections } = model.trip;
    const changes = [
      ...renumberChanges("section", sections.map((section) => section.id)),
      createChange("section", id, { sortOrder: sections.length, title: t("undatedTitle") }),
    ];

    if (await saver.save(changes, { toastOnError: "save", wholeTrip: true })) {
      onDone?.();
      router.push(routes.tripPage(tripId, layout, `days/${id}`));
    }
  };

  return (
    <button
      aria-busy={saver.isSaving || undefined}
      className={cn(NAV_ITEM_CLASS, "w-full cursor-pointer py-1.5 text-start text-muted-foreground hover:text-foreground disabled:cursor-wait")}
      disabled={saver.isSaving}
      type="button"
      onClick={() => void add()}
    >
      <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/25">
        {saver.isSaving
          ? <LoaderCircleIcon className="size-3.5 motion-safe:animate-spin" />
          : <CalendarPlusIcon className="size-3.5" />}
      </span>
      {t("addUndated")}
    </button>
  );
}
