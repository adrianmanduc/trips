"use client";

import { FileJsonIcon, TriangleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { toastManager } from "@/components/ui/toast";
import { useCountryNames } from "@/hooks/use-country-names";
import { useRequestErrorToast } from "@/hooks/use-request-error-toast";
import { useText } from "@/hooks/use-text";
import { routes } from "@/utils/routes";

import {
  tripMutations, useConfirmImport, useImportIntoTrip, usePreviewImport
} from "../../api/mutations";
import { toSaveError } from "../../domain/edit/save-error";
import { TRIP_DOCUMENT_LIMITS } from "../../schema/limits";

import { useBusyDialog } from "./use-dialog-guard";
import { useTripDates } from "./use-trip-dates";

import type { TripDocumentIssue } from "../../domain/document-issues";
import type { TripDocumentSummary } from "../../domain/summary";
import type { ImportPreview } from "../../types";

const MAX_FILE_MEGABYTES = TRIP_DOCUMENT_LIMITS.maxBytes / (1024 * 1024);

/** Issues shown before "and N more"; the rest add little. */
const SHOWN_ISSUES = 8;

const COUNT_KEYS = [
  "days", "undatedSections", "items", "places", "accommodations", "drivingPlans", "carRentals", "todos", "notes",
  "resources",
  "privateDetails",
] as const satisfies readonly (keyof TripDocumentSummary)[];

type Picked = { name: string, text: string };

/** Importing into an existing trip: it keeps the trip, and replaces everything in it. */
export type ImportTarget = { tripId: string, title: string, revision: number };

function IssueList({ issues }: { issues: TripDocumentIssue[] }) {
  const t = useText("trips.import");
  const hidden = issues.length - SHOWN_ISSUES;

  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
      <p className="flex items-center gap-2 font-medium text-destructive">
        <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
        {t("invalidTitle")}
      </p>
      <ul className="mt-3 flex flex-col gap-2 text-sm">
        {issues.slice(0, SHOWN_ISSUES).map((issue, index) => (
          <li key={`${issue.code}-${issue.path}-${index}`} className="wrap-anywhere">
            {t(`issues.${issue.code}`, { size: MAX_FILE_MEGABYTES })}
            {/* Paths are technical locations in the file, never translated. */}
            {issue.path && <span className="text-muted-foreground">
              {" "}
              {t("issueAt", { path: issue.path })}
            </span>}
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className="mt-2 text-sm text-muted-foreground">{t("moreIssues", { count: hidden })}</p>}
    </div>
  );
}

function SummaryCard({ summary }: { summary: TripDocumentSummary }) {
  const t = useText("trips.import");
  const formatDates = useTripDates();
  const countryName = useCountryNames();
  const window = summary.travelWindow;

  return (
    <div className="rounded-lg border border-border bg-muted/40 p-4">
      <p className="text-sm font-medium text-muted-foreground">{t("previewTitle")}</p>
      <p className="mt-1 text-lg font-semibold wrap-anywhere">{summary.title}</p>
      <p className="text-muted-foreground">
        {formatDates({
          endDate: window && "endDate" in window ? window.endDate : null,
          startDate: window && "startDate" in window ? window.startDate : null,
          windowMonth: window && "month" in window ? window.month : null,
          windowYear: window && "month" in window ? window.year ?? null : null,
        })}
      </p>
      {summary.countries.length > 0 && (
        <p className="text-sm text-foreground/80">{summary.countries.map(countryName).join(", ")}</p>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        {COUNT_KEYS.filter((key) => summary[key] > 0).map((key) => (
          <li key={key}>{t(`counts.${key}`, { count: summary[key] })}</li>
        ))}
      </ul>
    </div>
  );
}

function ImportTripForm({ into, onClose }: { onClose: () => void, into?: ImportTarget }) {
  const t = useText("trips.import");
  const router = useRouter();
  const showError = useRequestErrorToast();
  const preview = usePreviewImport();
  const confirmNew = useConfirmImport();
  const confirmInto = useImportIntoTrip();
  const confirm = into ? confirmInto : confirmNew;
  // Replacing a trip loses what's in it: the person says they understand before it's offered.
  const [understood, setUnderstood] = useState(false);
  // The trip as it was when the dialog opened: the replace applies only to that version, so an
  // edit made meanwhile (by anyone) is never overwritten without a fresh look and confirmation.
  const [openedAt, setOpenedAt] = useState(into?.revision);
  const [changedMeanwhile, setChangedMeanwhile] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [result, setResult] = useState<ImportPreview | null>(null);
  // One key per chosen file: a retried confirm returns the trip it created.
  const [operationKey, setOperationKey] = useState(() => globalThis.crypto.randomUUID());

  const choose = () => inputRef.current?.click();

  const onFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }

    setResult(null);
    setUnderstood(false);
    setOperationKey(globalThis.crypto.randomUUID());

    // Checked here too so a huge file is never read into memory or uploaded.
    if (file.size > TRIP_DOCUMENT_LIMITS.maxBytes) {
      setPicked({ name: file.name, text: "" });
      setResult({ issues: [{ code: "too_large", path: "" }], ok: false });
      return;
    }

    const text = await file.text();
    setPicked({ name: file.name, text });
    check(text);
  };

  const check = (text: string) => preview.mutate(text, {
    onError: (error) => showError(error),
    onSuccess: setResult,
  });

  // The file was read but the check itself failed (offline, server error): it can be retried as is.
  const checkFailed = picked !== null && result === null && !preview.isPending && preview.isError;

  const onConfirm = () => {
    if (!picked || confirm.isPending) {
      return;
    }

    if (into) {
      if (!understood) {
        return;
      }

      confirmInto.mutate({ input: { document: picked.text, expectedRevision: openedAt ?? into.revision }, tripId: into.tripId }, {
        onError: (error) => {
          if (toSaveError(error).kind === "conflict") {
            // Ask again before replacing the newer version.
            setChangedMeanwhile(true);
            setUnderstood(false);
          } else {
            showError(error);
          }
        },
        onSuccess: () => {
          toastManager.add({ title: t("into.done"), type: "success" });
          onClose();
          // Its days were replaced too, so the trip opens on its summary.
          router.push(routes.tripPlan(into.tripId));
        },
      });

      return;
    }

    confirmNew.mutate({ document: picked.text, operationKey }, {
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
        <DialogTitle>{into ? t("into.title") : t("title")}</DialogTitle>
        <DialogDescription>{into ? t("into.description", { title: into.title }) : t("description")}</DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-4">
        {/* Accepting .json lets phones offer their Files app. */}
        <input
          ref={inputRef}
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          type="file"
          onChange={(event) => {
            void onFile(event.target.files?.[0]);
            // Allow choosing the same file again after fixing it.
            event.target.value = "";
          }}
        />
        {picked && (
          <p className="flex items-center gap-2 text-sm wrap-anywhere text-muted-foreground">
            <FileJsonIcon aria-hidden="true" className="size-4 shrink-0" />
            {t("fileLabel", { name: picked.name })}
          </p>
        )}
        {preview.isPending && (
          <p aria-live="polite" className="flex items-center gap-3 text-sm text-muted-foreground">
            <Spinner className="[&_svg]:size-5" />
            {t("checking")}
          </p>
        )}
        {result && !result.ok && <IssueList issues={result.issues} />}
        {result?.ok && <SummaryCard summary={result.summary} />}
        {result?.ok && result.upgradedFrom !== null && (
          <p className="text-sm text-muted-foreground">{t("upgraded")}</p>
        )}
        {into && result?.ok && (
          <div className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4" role="alert">
            <p className="flex items-start gap-2 text-sm font-medium text-destructive">
              <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t("into.warning", { title: into.title })}
            </p>
            <p className="text-sm text-muted-foreground">{t("into.exportFirst")}</p>
            {changedMeanwhile
              ? (
                <div className="flex flex-col items-start gap-2 text-sm">
                  <p>{t("into.changedMeanwhile")}</p>
                  <Button
                    color="secondary"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setOpenedAt(into.revision);
                      setChangedMeanwhile(false);
                    }}
                  >
                    {t("into.useLatest")}
                  </Button>
                </div>
              )
              : <Checkbox checked={understood} label={t("into.understood")} onCheckedChange={(checked) => setUnderstood(Boolean(checked))} />}
          </div>
        )}
        {!picked && (
          <Button fullWidth size="lg" startContent={<FileJsonIcon aria-hidden="true" />} variant="outline" onClick={choose}>
            {t("chooseFile")}
          </Button>
        )}
      </DialogPanel>
      <DialogFooter>
        {/* Secondary first, primary last (the dialog stacks them on phones). */}
        {result?.ok ? null : (
          <Button disabled={confirm.isPending} size="lg" variant="ghost" onClick={onClose}>{t("cancel")}</Button>
        )}
        {picked && !preview.isPending && (
          <Button disabled={confirm.isPending} size="lg" variant={result?.ok || checkFailed ? "ghost" : "outline"} onClick={choose}>
            {t("chooseAnother")}
          </Button>
        )}
        {checkFailed && picked && (
          <Button size="lg" onClick={() => check(picked.text)}>{t("retry")}</Button>
        )}
        {result?.ok && (
          <Button
            color={into ? "destructive" : undefined}
            disabled={Boolean(into) && (!understood || changedMeanwhile)}
            loading={confirm.isPending}
            size="lg"
            onClick={onConfirm}
          >
            {into ? t("into.submit") : t("submit")}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

type ImportTripDialogProps = {
  open: boolean,
  onOpenChange: (open: boolean) => void,
  /** Import into this existing trip, replacing everything in it; omit to import as a new trip. */
  into?: ImportTarget
};

/**
 * Imports a Trip JSON file: choose, preview (or see the problems), confirm.
 * As a new trip by default; with `into`, into an existing trip, after a
 * warning that everything in it is replaced and the person confirms.
 */
export function ImportTripDialog({ into, onOpenChange, open }: ImportTripDialogProps) {
  const guard = useBusyDialog((into ? tripMutations.importIntoTrip() : tripMutations.confirmImport()).mutationKey);

  return (
    <Dialog open={open} onOpenChange={guard.onOpenChange(onOpenChange)}>
      <DialogContent className="sm:max-w-md">
        <ImportTripForm into={into} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
