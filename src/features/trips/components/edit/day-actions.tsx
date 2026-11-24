"use client";

import { CalendarPlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { useTripContext } from "../shell/trip-context";

import { useRecordVersion, useSaveTripChanges } from "./use-save-trip-changes";

import type { TripChange } from "../../schema/trip-changes";

/** Adds an undated day (ideas, a flexible day) after the last one and opens it. */
export function AddUndatedDayButton({ onDone }: { onDone?: () => void }) {
  const t = useText("trips.edit.day");
  const router = useRouter();
  const { layout, model, tripId } = useTripContext();
  const saver = useSaveTripChanges();

  const add = async () => {
    const id = crypto.randomUUID();
    // The new day goes last; the days are renumbered with it, since deleted days leave gaps.
    const sections = model.trip.sections as { id: string }[];
    const changes = [
      ...sections.map((section, index) => ({ entity: "section", fields: { sortOrder: index }, id: section.id, op: "update" }) as TripChange),
      { entity: "section", fields: { sortOrder: sections.length, title: t("undatedTitle") }, id, op: "create" } as TripChange,
    ];

    if (await saver.save(changes, { wholeTrip: true })) {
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

/**
 * Deletes an undated day after confirming (everything on it goes too). Days
 * that come from the trip's dates are removed by changing the dates instead.
 */
export function DeleteDayButton({ sectionId }: { sectionId: string }) {
  const t = useText("trips.edit.day");
  const router = useRouter();
  const { layout, tripId } = useTripContext();
  const saver = useSaveTripChanges();
  const versionOf = useRecordVersion();
  const [confirming, setConfirming] = useState(false);

  const remove = async () => {
    const version = versionOf(sectionId);
    const change = { entity: "section", id: sectionId, op: "delete", ...(version === undefined ? {} : { expectedVersion: version }) } as TripChange;

    if (await saver.save([change])) {
      router.push(routes.tripPage(tripId, layout));
    }
  };

  return (
    <>
      <Button color="destructive" loading={saver.isSaving} size="sm" variant="ghost" onClick={() => setConfirming(true)}>
        <Trash2Icon aria-hidden="true" />
        {t("deleteDay")}
      </Button>
      <ConfirmationDialog
        cancelLabel={t("keep")}
        confirmLabel={t("deleteConfirm")}
        description={t("deleteDescription")}
        open={confirming}
        title={t("deleteTitle")}
        onConfirm={() => void remove()}
        onOpenChange={setConfirming}
      />
    </>
  );
}
