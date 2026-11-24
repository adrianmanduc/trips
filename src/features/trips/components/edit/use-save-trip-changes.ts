"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { toastManager } from "@/components/ui/toast";
import { useText } from "@/hooks/use-text";

import { useApplyTripChanges } from "../../api/mutations";
import { tripQueries } from "../../api/queries";
import { toSaveError } from "../../domain/edit/save-error";
import { useTripContext } from "../shell/trip-context";

import type { SaveError } from "../../domain/edit/save-error";
import type { TripChange } from "../../schema/trip-changes";

type SaveOptions = {
  /**
   * Multi-record edits (reorders, moves that renumber a list) check the whole
   * trip's revision; single-record edits check that record's version instead.
   */
  wholeTrip?: boolean,
  /**
   * For actions outside a sheet (deletes, adding a day), which have nowhere to
   * show the error: a toast says whether the trip changed elsewhere or the
   * save failed.
   */
  toastOnError?: "save" | "delete"
};

/**
 * Saves an edit sheet's changes as one change set. Returns true when saved
 * (a "Saved" toast shows and the trip refetches). On failure it keeps a
 * `SaveError` for the sheet: a conflict (the trip changed elsewhere; `reload`
 * fetches the latest while the sheet keeps its input), invalid input mapped
 * to fields, or a general failure.
 */
export function useSaveTripChanges() {
  const t = useText("trips.edit");
  const { model, tripId } = useTripContext();
  const apply = useApplyTripChanges();
  const queryClient = useQueryClient();
  const [error, setError] = useState<SaveError | null>(null);

  const save = async (changes: TripChange[], { toastOnError, wholeTrip = false }: SaveOptions = {}): Promise<boolean> => {
    if (changes.length === 0) {
      return true;
    }

    setError(null);

    try {
      await apply.mutateAsync({
        changeSet: { changes, expectedRevision: wholeTrip && model.audience === "member" ? model.revision : null },
        tripId,
      });
      toastManager.add({ title: t("saved"), type: "success" });

      return true;
    } catch (caught) {
      const saveError = toSaveError(caught);
      setError(saveError);

      if (toastOnError) {
        toastManager.add({
          title: saveError.kind === "conflict" ? t("conflictToast") : t(toastOnError === "delete" ? "deleteFailed" : "failed"),
          type: "error",
        });
      }

      return false;
    }
  };

  return {
    error,
    isSaving: apply.isPending,
    reload: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: tripQueries.detail(tripId).queryKey });
    },
    reset: () => setError(null),
    save,
  };
}

/** The record version an update or delete is checked against (members only carry versions). */
export function useRecordVersion() {
  const { model } = useTripContext();

  return (id: string): number | undefined => (model.audience === "member" ? model.versions[id] : undefined);
}
