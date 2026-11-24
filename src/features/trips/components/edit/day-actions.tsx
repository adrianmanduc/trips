"use client";

import { CalendarPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { createChange, renumberChanges } from "../../domain/edit/record-changes";
import { useMemberTrip } from "../shell/trip-context";

import { useSaveTripChanges } from "./use-save-trip-changes";

/** Adds an undated day (ideas, a flexible day) after the last one and opens it. */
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
    <Button
      className="justify-start"
      color="secondary"
      loading={saver.isSaving}
      size="sm"
      variant="ghost"
      onClick={() => void add()}
    >
      <CalendarPlusIcon aria-hidden="true" />
      {t("addUndated")}
    </Button>
  );
}
