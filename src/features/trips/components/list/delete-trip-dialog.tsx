"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";

import { FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toastManager } from "@/components/ui/toast";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { getHttpErrorCategory } from "@/lib/http";

import { tripMutations, useDeleteTrip } from "../../api/mutations";
import { tripQueries } from "../../api/queries";

import { useBusyDialog, useLingeringItem } from "./use-dialog-guard";

import type { TripListItem } from "../../types";

/** Whitespace and case never block a confirmation; the words must match. */
const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase();

/** What deleting needs: the trip, and the revision the person saw (a newer one refuses the delete). */
export type DeletableTrip = Pick<TripListItem, "id" | "revision" | "title">;

function DeleteTripForm({ onClose, onDeleted, trip }: { trip: DeletableTrip, onClose: () => void, onDeleted?: () => void }) {
  const t = useText("trips.delete");
  const queryClient = useQueryClient();
  const showError = useRequestErrorToast();
  const remove = useDeleteTrip();
  const formId = useId();
  const [typed, setTyped] = useState("");
  const isConfirmed = normalize(typed) === normalize(trip.title);

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    if (!isConfirmed || remove.isPending) {
      return;
    }

    // The list's revision guards against deleting a trip someone just changed.
    remove.mutate({ expectedRevision: trip.revision, tripId: trip.id }, {
      onError: (error) => {
        // Someone else deleted it first: the outcome is what was asked for.
        if (getHttpErrorCategory(error) === "notFound") {
          toastManager.add({ title: t("deleted", { title: trip.title }), type: "success" });
          onClose();
          onDeleted?.();
          return;
        }

        if (getHttpErrorCategory(error) === "conflict") {
          toastManager.add({ title: t("changed"), type: "warning" });
          void queryClient.invalidateQueries({ queryKey: tripQueries.list().queryKey });
          void queryClient.invalidateQueries({ queryKey: tripQueries.detail(trip.id).queryKey });
          onClose();
          return;
        }

        showError(error);
      },
      onSuccess: () => {
        toastManager.add({ title: t("deleted", { title: trip.title }), type: "success" });
        onClose();
        onDeleted?.();
      },
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">{t("title", { title: trip.title })}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t("keepCopy")}</p>
        <form noValidate id={formId} onSubmit={onSubmit}>
          <FormField label={t("confirmLabel")}>
            {(props) => (
              <Input
                {...props}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                placeholder={trip.title}
                spellCheck={false}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
              />
            )}
          </FormField>
        </form>
      </DialogPanel>
      <DialogFooter>
        <Button disabled={remove.isPending} size="lg" variant="ghost" onClick={onClose}>{t("cancel")}</Button>
        <Button
          color="destructive"
          disabled={!isConfirmed}
          form={formId}
          loading={remove.isPending}
          size="lg"
          type="submit"
        >
          {t("submit")}
        </Button>
      </DialogFooter>
    </>
  );
}

type DeleteTripDialogProps = {
  /** The trip to delete; null keeps the dialog closed. */
  trip: DeletableTrip | null,
  onClose: () => void,
  /** After the trip is gone (deleted here or by someone else), e.g. to leave its pages. */
  onDeleted?: () => void
};

/**
 * Permanently deletes a trip after the person types its name: the one
 * action in the list that cannot be undone gets the strongest confirmation.
 */
export function DeleteTripDialog({ onClose, onDeleted, trip }: DeleteTripDialogProps) {
  const { onOpenChange } = useBusyDialog(tripMutations.delete().mutationKey);
  const { clear, shown } = useLingeringItem(trip);

  return (
    <Dialog
      open={trip !== null}
      onOpenChange={onOpenChange((open) => !open && onClose())}
      onOpenChangeComplete={(open) => !open && clear()}
    >
      <DialogContent className="sm:max-w-md">
        {shown && <DeleteTripForm trip={shown} onClose={onClose} onDeleted={onDeleted} />}
      </DialogContent>
    </Dialog>
  );
}
