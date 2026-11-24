"use client";

import { RotateCwIcon, Trash2Icon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { Button } from "@/components/ui/button";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle
} from "@/components/ui/sheet";
import { useText } from "@/hooks/use-text";

import type { SaveError } from "../../domain/edit/save-error";
import type { ReactNode } from "react";

const DESKTOP = "(min-width: 640px)";

/** Side sheet from `sm` up, bottom sheet on phones (decided once the sheet opens; it only renders client-side). */
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DESKTOP);
      query.addEventListener("change", onChange);

      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

type EditSheetProps = {
  open: boolean,
  /** Called to close (after Save, Cancel or a confirmed discard). */
  onClose: () => void,
  title: string,
  description?: string,
  children: ReactNode,
  onSave: () => void,
  isSaving: boolean,
  /** The form differs from the record: closing asks before discarding. */
  isDirty: boolean,
  /** Drops the draft (Cancel and a confirmed discard call it before closing). */
  onDiscard: () => void,
  /** The draft was restored from an earlier visit. */
  restored?: boolean,
  error?: SaveError | null,
  /** Refetches the trip after a conflict; the input stays. */
  onReload?: () => void,
  /** A message for an invalid save that no field shows. */
  formError?: string | null,
  /** Offers Delete in the footer (the caller confirms). */
  onDelete?: () => void,
  saveLabel?: string,
  /** The record no longer exists (deleted elsewhere): says so instead of the form, and nothing can be saved. */
  goneMessage?: string | null
};

/**
 * Where one record is edited in Plan: a side sheet on desktop and a
 * full-height bottom sheet on phones, the form scrolling between a header
 * and a footer that stays above the keyboard. Closing with unsaved changes
 * asks first; it can't close while saving. A conflict keeps the input and
 * offers to reload the latest trip.
 */
export function EditSheet({
  children, description, error, formError, goneMessage, isDirty, isSaving, onClose, onDelete, onDiscard, onReload, onSave, open, restored = false,
  saveLabel, title,
}: EditSheetProps) {
  const t = useText("trips.edit");
  const isDesktop = useIsDesktop();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const requestClose = () => {
    if (isSaving) {
      return;
    }

    if (isDirty) {
      setConfirmDiscard(true);
    } else {
      onDiscard();
      onClose();
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => !next && requestClose()}>
        <SheetContent
          className={isDesktop
            ? "data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
            // Same variant as the sheet's own `h-auto`, so the fixed height wins and long forms scroll inside.
            : "rounded-t-3xl pb-[env(safe-area-inset-bottom)] data-[side=bottom]:h-[94svh]"}
          side={isDesktop ? "right" : "bottom"}
        >
          <form
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault();
              onSave();
            }}
          >
            <SheetHeader className="border-b border-border px-5 pt-5 pb-4">
              <SheetTitle>{title}</SheetTitle>
              {description && <SheetDescription>{description}</SheetDescription>}
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-5">
              {restored && <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">{t("draftRestored")}</p>}
              {error?.kind === "conflict" && (
                <div className="flex flex-col items-start gap-2 rounded-xl border border-callout-alert-border bg-callout-alert px-3 py-2.5 text-sm" role="alert">
                  <p>{t("conflict")}</p>
                  {onReload && (
                    <Button color="secondary" size="sm" type="button" variant="outline" onClick={onReload}>
                      <RotateCwIcon aria-hidden="true" />
                      {t("reload")}
                    </Button>
                  )}
                </div>
              )}
              {(formError || error?.kind === "failed") && (
                <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive" role="alert">
                  {formError ?? t("failed")}
                </p>
              )}
              {goneMessage
                ? <p className="rounded-xl border border-callout-alert-border bg-callout-alert px-3 py-2.5 text-sm" role="alert">{goneMessage}</p>
                : children}
            </div>
            <SheetFooter className="flex-row items-center gap-2 border-t border-border bg-background px-5 py-3">
              {onDelete && !goneMessage && (
                <Button color="destructive" disabled={isSaving} type="button" variant="ghost" onClick={onDelete}>
                  <Trash2Icon aria-hidden="true" />
                  {t("delete")}
                </Button>
              )}
              <div className="ms-auto flex gap-2">
                <Button color="secondary" disabled={isSaving} type="button" variant="outline" onClick={requestClose}>{t("cancel")}</Button>
                <Button disabled={Boolean(goneMessage)} loading={isSaving} type="submit">{saveLabel ?? t("save")}</Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
      <ConfirmationDialog
        cancelLabel={t("keepEditing")}
        confirmLabel={t("discard")}
        description={t("discardDescription")}
        open={confirmDiscard}
        title={t("discardTitle")}
        onConfirm={() => {
          onDiscard();
          onClose();
        }}
        onOpenChange={setConfirmDiscard}
      />
    </>
  );
}
