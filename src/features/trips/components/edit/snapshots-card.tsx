"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  HistoryIcon, MoreHorizontalIcon, RotateCcwIcon, SaveIcon, Trash2Icon, TriangleAlertIcon
} from "lucide-react";
import { useFormatter, useNow } from "next-intl";
import { useId, useState } from "react";

import { ConfirmationDialog } from "@/components/common/confirmation-dialog";
import { FormField } from "@/components/common/form-field";
import { SettingsCard } from "@/components/common/settings-card";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { toastManager } from "@/components/ui/toast";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { isHttpClientError } from "@/lib/http";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";
import { cn } from "@/utils/styles";

import { useDeleteSnapshot, useRestoreSnapshot, useSaveSnapshot } from "../../api/mutations";
import { tripQueries } from "../../api/queries";
import { toSaveError } from "../../domain/edit/save-error";
import { SNAPSHOT_NAME_MAX } from "../../schema/requests";
import { TripSummaryCard } from "../list/trip-summary-card";

import type { TripSnapshotListItem } from "../../types";

type Text = ReturnType<typeof useText>;

const nameOf = (snapshot: TripSnapshotListItem, t: Text) => snapshot.name ?? t(`kind.${snapshot.kind}`);

function SnapshotRow({
  onDelete, onRestore, snapshot,
}: { snapshot: TripSnapshotListItem, onRestore: () => void, onDelete: () => void }) {
  const t = useText("trips.edit.trip.snapshots");
  const format = useFormatter();
  // "5 minutes ago" moves on while Settings stays open.
  const now = useNow({ updateInterval: 60_000 });
  const name = nameOf(snapshot, t);
  const createdAt = new Date(snapshot.createdAt);
  const who = snapshot.kind !== "manual" ? t("automatic") : snapshot.byYou ? t("byYou") : t("byOther");

  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <HistoryIcon
        aria-hidden="true"
        className={cn("size-4.5 shrink-0", snapshot.kind === "manual" ? "text-brand-text" : "text-muted-foreground")}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium wrap-anywhere">{name}</p>
        <p className="text-sm text-muted-foreground">
          {/* The exact moment on hover; "2 days ago" is what matters at a glance. */}
          <time dateTime={snapshot.createdAt} title={format.dateTime(createdAt, { dateStyle: "medium", timeStyle: "short" })}>
            {t("meta", { when: format.relativeTime(createdAt, now), who })}
          </time>
        </p>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button iconOnly aria-label={t("actions", { name })} color="secondary" size="sm" variant="ghost" />}>
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem onClick={onRestore}>
            <RotateCcwIcon aria-hidden="true" />
            {t("restore")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2Icon aria-hidden="true" />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** An optional name, then saves the trip as it is now. */
function SaveSnapshotDialog({ onClose, tripId }: { tripId: string, onClose: () => void }) {
  const t = useText("trips.edit.trip.snapshots");
  const formId = useId();
  const save = useSaveSnapshot(tripId);
  const showError = useRequestErrorToast();
  const [name, setName] = useState("");

  const onSubmit = () => {
    if (save.isPending) {
      return;
    }

    save.mutate({ name: name.trim() || undefined }, {
      onError: (error) => {
        const reason = toSaveError(error);

        if (reason.kind === "invalid" && reason.code === "too_many_snapshots") {
          toastManager.add({ title: t("tooMany"), type: "error" });
        } else {
          showError(error);
        }
      },
      onSuccess: () => {
        toastManager.add({ title: t("saved"), type: "success" });
        onClose();
      },
    });
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("saveDialog.title")}</DialogTitle>
          <DialogDescription>{t("saveDialog.description")}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <form
            noValidate
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <FormField hint={t("saveDialog.nameHint")} label={t("saveDialog.name")}>
              {(props) => (
                <Input
                  {...props}
                  autoComplete="off"
                  className="text-base sm:text-sm"
                  maxLength={SNAPSHOT_NAME_MAX}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              )}
            </FormField>
          </form>
        </DialogPanel>
        <DialogFooter>
          <Button disabled={save.isPending} size="lg" variant="ghost" onClick={onClose}>{t("saveDialog.cancel")}</Button>
          <Button form={formId} loading={save.isPending} size="lg" type="submit">{t("saveDialog.submit")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Why a restore can't be compared: the snapshot is gone (deleted by someone,
 * or pruned), it no longer fits the trip format, or loading it failed.
 */
function previewProblemOf(error: unknown): "gone" | "invalid" | "loadFailed" {
  if (isHttpClientError(error) && error.response?.status === HTTP_STATUS_CODES.NOT_FOUND) {
    return "gone";
  }

  return toSaveError(error).kind === "invalid" ? "invalid" : "loadFailed";
}

/**
 * The snapshot next to the trip as it is now, then a restore at the revision
 * that was compared. If someone changes the trip meanwhile, nothing is
 * restored and the comparison loads again.
 */
function RestoreDialog({
  onClose, snapshot, tripId,
}: { tripId: string, snapshot: TripSnapshotListItem, onClose: () => void }) {
  const t = useText("trips.edit.trip.snapshots");
  const preview = useQuery(tripQueries.restorePreview(tripId, snapshot.id));
  const restore = useRestoreSnapshot(tripId);
  const showError = useRequestErrorToast();
  const [changedMeanwhile, setChangedMeanwhile] = useState(false);
  const problem = preview.isError ? previewProblemOf(preview.error) : null;
  const queryClient = useQueryClient();
  // A snapshot that's gone shouldn't stay in the list behind the dialog.
  const close = () => {
    if (problem === "gone") {
      void queryClient.invalidateQueries({ queryKey: tripQueries.snapshots(tripId).queryKey });
    }

    onClose();
  };

  const onConfirm = () => {
    if (!preview.data || restore.isPending) {
      return;
    }

    restore.mutate({ expectedRevision: preview.data.revision, snapshotId: snapshot.id }, {
      onError: (error) => {
        // The comparison reloads by itself: a restore refreshes the trip, and it's keyed under it.
        if (toSaveError(error).kind === "conflict") {
          setChangedMeanwhile(true);
        } else {
          showError(error);
        }
      },
      onSuccess: () => {
        toastManager.add({ title: t("restored"), type: "success" });
        onClose();
      },
    });
  };

  return (
    <Dialog open onOpenChange={(next) => !next && !restore.isPending && close()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("restoreDialog.title")}</DialogTitle>
          <DialogDescription className="wrap-anywhere">{nameOf(snapshot, t)}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-4">
          {preview.isPending && (
            <p aria-live="polite" className="flex items-center gap-3 text-sm text-muted-foreground">
              <Spinner className="[&_svg]:size-5" />
              {t("restoreDialog.loading")}
            </p>
          )}
          {problem && (
            <p className="flex items-start gap-2 text-sm text-destructive" role="alert">
              <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t(`restoreDialog.${problem}`)}
            </p>
          )}
          {preview.data && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <TripSummaryCard className="border-brand/40 bg-brand-subtle/40" label={t("restoreDialog.snapshot")} summary={preview.data.snapshot} />
                <TripSummaryCard label={t("restoreDialog.current")} summary={preview.data.current} />
              </div>
              {preview.data.upgradedFrom !== null && <p className="text-sm text-muted-foreground">{t("restoreDialog.upgraded")}</p>}
              <p className="max-w-prose text-sm">{t("restoreDialog.explanation")}</p>
              {changedMeanwhile && (
                <p className="text-sm font-medium text-warning-foreground" role="status">{t("restoreDialog.changedMeanwhile")}</p>
              )}
            </>
          )}
        </DialogPanel>
        <DialogFooter>
          <Button disabled={restore.isPending} size="lg" variant="ghost" onClick={close}>{t("restoreDialog.cancel")}</Button>
          {/* Only a failed load is worth retrying; a missing or broken snapshot stays that way. */}
          {problem === "loadFailed" && <Button size="lg" onClick={() => void preview.refetch()}>{t("restoreDialog.retry")}</Button>}
          {!problem && (
            <Button
              disabled={!preview.data || preview.isFetching}
              loading={restore.isPending}
              size="lg"
              onClick={onConfirm}
            >
              <RotateCcwIcon aria-hidden="true" />
              {t("restoreDialog.submit")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type OpenDialog =
  | { kind: "save" }
  | { kind: "restore", snapshot: TripSnapshotListItem }
  | { kind: "delete", snapshot: TripSnapshotListItem };

/**
 * Settings → Snapshots: saved versions of the trip, newest first. Save one
 * by hand (kept until deleted), or find the ones saved automatically before
 * an import, a date change or a restore; restore any of them after comparing
 * it with the trip as it is now.
 */
export function SnapshotsCard({ tripId }: { tripId: string }) {
  const t = useText("trips.edit.trip.snapshots");
  const snapshots = useQuery(tripQueries.snapshots(tripId));
  const remove = useDeleteSnapshot(tripId);
  const showError = useRequestErrorToast();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  const body = snapshots.isPending
    ? <Skeleton className="h-12 w-full rounded-xl" />
    : snapshots.isError
      ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p className="text-destructive">{t("loadFailed")}</p>
          <Button color="secondary" size="sm" variant="outline" onClick={() => void snapshots.refetch()}>{t("retry")}</Button>
        </div>
      )
      : snapshots.data.length === 0
        ? <p className="text-sm text-muted-foreground">{t("empty")}</p>
        : (
          <ul className="divide-y divide-border/70">
            {snapshots.data.map((snapshot) => (
              <SnapshotRow
                key={snapshot.id}
                snapshot={snapshot}
                onDelete={() => setDialog({ kind: "delete", snapshot })}
                onRestore={() => setDialog({ kind: "restore", snapshot })}
              />
            ))}
          </ul>
        );

  return (
    <>
      <SettingsCard
        action={(
          <Button color="secondary" size="sm" variant="outline" onClick={() => setDialog({ kind: "save" })}>
            <SaveIcon aria-hidden="true" />
            {t("save")}
          </Button>
        )}
        title={t("title")}
      >
        <p className="max-w-prose text-sm text-muted-foreground">{t("description")}</p>
        {body}
        <p className="max-w-prose text-xs text-muted-foreground">{t("keepsDetails")}</p>
      </SettingsCard>
      {dialog?.kind === "save" && <SaveSnapshotDialog tripId={tripId} onClose={close} />}
      {dialog?.kind === "restore" && <RestoreDialog snapshot={dialog.snapshot} tripId={tripId} onClose={close} />}
      {dialog?.kind === "delete" && (
        <ConfirmationDialog
          open
          cancelLabel={t("deleteConfirm.cancel")}
          confirmLabel={t("deleteConfirm.confirm")}
          description={t("deleteConfirm.description")}
          icon={<Trash2Icon aria-hidden="true" className="size-4" />}
          title={t("deleteConfirm.title", { name: nameOf(dialog.snapshot, t) })}
          onConfirm={() => remove.mutate(dialog.snapshot.id, {
            onError: (error) => showError(error),
            onSuccess: () => toastManager.add({ title: t("deleted"), type: "success" }),
          })}
          onOpenChange={(open) => !open && close()}
        />
      )}
    </>
  );
}
