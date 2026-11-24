"use client";

import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { toastManager } from "@/components/ui/toast";
import { useText } from "@/hooks/use-text";

import { deleteChange } from "../../domain/edit/record-changes";

import { useRecordVersion, useSaveTripChanges } from "./use-save-trip-changes";

import type { TripChange } from "../../schema/trip-changes";

type DeleteRecordDialogProps = {
  entity: TripChange["entity"],
  id: string,
  open: boolean,
  onOpenChange: (open: boolean) => void,
  /** After the record is gone (e.g. close its sheet). */
  onDeleted: () => void,
  title: string,
  description: string,
  confirmLabel: string
};

/** Asks before deleting one record, then deletes it (checked against its version). */
export function DeleteRecordDialog({
  confirmLabel, description, entity, id, onDeleted, onOpenChange, open, title,
}: DeleteRecordDialogProps) {
  const t = useText("trips.edit");
  const versionOf = useRecordVersion();
  const saver = useSaveTripChanges();

  const remove = async () => {
    if (await saver.save([deleteChange(entity, id, versionOf(id))])) {
      onDeleted();
    } else {
      toastManager.add({ title: t("deleteFailed"), type: "error" });
    }
  };

  return (
    <ConfirmationDialog
      cancelLabel={t("keep")}
      confirmLabel={confirmLabel}
      description={description}
      open={open}
      title={title}
      onConfirm={() => void remove()}
      onOpenChange={onOpenChange}
    />
  );
}
