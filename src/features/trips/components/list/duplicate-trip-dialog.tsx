"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import { tripMutations, useDuplicateTrip } from "../../api/mutations";

import { useBusyDialog, useLingeringItem } from "./use-dialog-guard";

import type { TripListItem } from "../../types";

function DuplicateTripForm({ onClose, trip }: { trip: TripListItem, onClose: () => void }) {
  const t = useText("trips.duplicate");
  const tCreate = useText("trips.create");
  const router = useRouter();
  const showError = useRequestErrorToast();
  const duplicate = useDuplicateTrip();
  const formId = useId();
  const [operationKey] = useState(() => globalThis.crypto.randomUUID());
  const [name, setName] = useState(() => t("defaultName", { title: trip.title }).slice(0, 200));
  const [submitted, setSubmitted] = useState(false);
  const isEmpty = !name.trim();

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitted(true);

    if (isEmpty || duplicate.isPending) {
      return;
    }

    duplicate.mutate({ input: { operationKey, title: name.trim() }, tripId: trip.id }, {
      onError: (error) => showError(error),
      onSuccess: ({ tripId }) => {
        onClose();
        router.push(routes.tripPlan(tripId));
      },
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <form noValidate id={formId} onSubmit={onSubmit}>
          <FormField error={submitted && isEmpty ? tCreate("errors.nameRequired") : undefined} label={t("nameLabel")}>
            {(props) => (
              <Input
                {...props}
                autoFocus
                autoComplete="off"
                maxLength={200}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </FormField>
        </form>
      </DialogPanel>
      <DialogFooter>
        <Button disabled={duplicate.isPending} size="lg" variant="ghost" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button form={formId} loading={duplicate.isPending} size="lg" type="submit">
          {t("submit")}
        </Button>
      </DialogFooter>
    </>
  );
}

type DuplicateTripDialogProps = {
  /** The trip to copy; null keeps the dialog closed. */
  trip: TripListItem | null,
  onClose: () => void
};

/** Copies a trip into an independent draft and opens the copy in Plan mode. */
export function DuplicateTripDialog({ onClose, trip }: DuplicateTripDialogProps) {
  const { onOpenChange } = useBusyDialog(tripMutations.duplicate().mutationKey);
  const { clear, shown } = useLingeringItem(trip);

  return (
    <Dialog
      open={trip !== null}
      onOpenChange={onOpenChange((open) => !open && onClose())}
      onOpenChangeComplete={(open) => !open && clear()}
    >
      <DialogContent className="sm:max-w-md">
        {shown && <DuplicateTripForm trip={shown} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
