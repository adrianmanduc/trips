"use client";

import {
  ArrowRightIcon, CalendarCheckIcon, CalendarOffIcon, CalendarPlusIcon, TriangleAlertIcon
} from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPanel, DialogTitle
} from "@/components/ui/dialog";
import { toastManager } from "@/components/ui/toast";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";

import { tripMutations, useConfirmDateRange, usePreviewDateRange } from "../../api/mutations";
import { toSaveError } from "../../domain/edit/save-error";
import { validateTripDates } from "../../domain/new-trip";
import { FormField } from "../list/form-field";
import { useBusyDialog } from "../list/use-dialog-guard";
import { useTripDates } from "../list/use-trip-dates";
import { useTripContext } from "../shell/trip-context";

import type { SaveIssue } from "../../domain/edit/save-error";
import type { DateRangePreview } from "../../types";
import type { ReactNode } from "react";

type Range = { startDate: string, endDate: string };
type Preview = DateRangePreview & { range: Range };

/** The new window as the API takes it: exact dates, or none. */
const toWindow = ({ endDate, startDate }: Range) => (startDate && endDate ? { endDate, startDate } : null);

function PreviewList({
  children, icon: Icon, title,
}: { title: string, icon: typeof CalendarCheckIcon, children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        {title}
      </h3>
      <ul className="flex max-h-48 scrollbar-subtle flex-col gap-1.5 overflow-y-auto ps-6 text-sm">{children}</ul>
    </section>
  );
}

function ChangeDatesForm({ onClose }: { onClose: () => void }) {
  const t = useText("trips.edit.dateRange");
  const tDates = useText("trips.create.errors");
  const tIssues = useText("trips.import.issues");
  const dates = useCalendarDates();
  const formatDates = useTripDates();
  const { model, tripId } = useTripContext();
  const preview = usePreviewDateRange();
  const confirm = useConfirmDateRange();
  const formId = useId();
  const { trip } = model;
  const current = trip.travelWindow;
  const initial: Range = current && "startDate" in current ? current : { endDate: "", startDate: "" };
  const [range, setRange] = useState<Range>(initial);
  const [tried, setTried] = useState(false);
  const [shown, setShown] = useState<Preview | null>(null);
  const [problem, setProblem] = useState<SaveIssue | "failed" | null>(null);
  // The preview was rebuilt because someone changed the trip after the first one.
  const [refreshed, setRefreshed] = useState(false);

  const errors = validateTripDates(range);
  const unchanged = range.startDate === initial.startDate && range.endDate === initial.endDate;
  const titleOf = (sectionId: string) => (trip.sections as { id: string, title: string }[]).find((section) => section.id === sectionId)?.title ?? "";
  const describe = (value: Range) => formatDates({
    endDate: value.endDate || null, startDate: value.startDate || null, windowMonth: null, windowYear: null,
  });
  const currentLabel = formatDates({
    endDate: current && "endDate" in current ? current.endDate : null,
    startDate: current && "startDate" in current ? current.startDate : null,
    windowMonth: current && "month" in current ? current.month : null,
    windowYear: current && "month" in current ? current.year ?? null : null,
  });

  const fail = (error: unknown) => {
    const saveError = toSaveError(error);
    setProblem(saveError.kind === "invalid" && saveError.issues[0] ? saveError.issues[0] : "failed");
  };

  const runPreview = (value: Range, { stale = false } = {}) => {
    setProblem(null);
    preview.mutate({ input: { window: toWindow(value) }, tripId }, {
      onError: (error) => {
        setShown(null);
        fail(error);
      },
      onSuccess: (result) => {
        setRefreshed(stale);
        setShown({ ...result, range: value });
      },
    });
  };

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);

    if (Object.keys(errors).length === 0 && !unchanged && !preview.isPending) {
      runPreview(range);
    }
  };

  const onConfirm = () => {
    if (!shown || confirm.isPending) {
      return;
    }

    setProblem(null);
    confirm.mutate({ input: { expectedRevision: shown.revision, window: toWindow(shown.range) }, tripId }, {
      onError: (error) => {
        // Someone changed the trip after this preview: show what the change would do now.
        if (toSaveError(error).kind === "conflict") {
          runPreview(shown.range, { stale: true });
          return;
        }

        fail(error);
      },
      onSuccess: () => {
        toastManager.add({ title: t("done"), type: "success" });
        onClose();
      },
    });
  };

  const fieldError = tried ? errors.startDate ?? errors.endDate : undefined;
  // A rule the new dates would break, in the words the file import uses; any other failure is generic.
  const reason = problem && problem !== "failed" && tIssues.has(problem.code as never) ? tIssues(problem.code as never) : null;
  const problemText = problem === "failed" ? t("failed") : problem ? (reason ? t("invalid", { reason }) : t("invalidOther")) : null;
  const problemNote = problemText && (
    <p className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {problemText}
    </p>
  );

  if (shown) {
    const nothingMoves = shown.unscheduledDays.length === 0 && shown.createdDays.length === 0;

    return (
      <>
        <DialogHeader>
          <DialogTitle>{t("previewTitle")}</DialogTitle>
          <DialogDescription>{t("previewDescription")}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-muted px-3 py-2.5 text-sm">
            <span className="text-muted-foreground">{currentLabel}</span>
            <ArrowRightIcon aria-label={t("to")} className="size-4 shrink-0 text-muted-foreground" />
            <span className="font-medium">{describe(shown.range)}</span>
          </p>
          {refreshed && (
            <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm" role="status">
              <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t("changedMeanwhile")}
            </p>
          )}
          {shown.keptDays.length > 0 && (
            <p className="flex items-center gap-2 text-sm">
              <CalendarCheckIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              {t("kept", { count: shown.keptDays.length })}
            </p>
          )}
          {shown.unscheduledDays.length > 0 && (
            <PreviewList icon={CalendarOffIcon} title={t("unscheduled", { count: shown.unscheduledDays.length })}>
              {shown.unscheduledDays.map((day) => (
                <li key={day.sectionId} className="wrap-anywhere">
                  <span className="text-muted-foreground">{dates.day(day.previousDate)}</span>
                  {" "}
                  {titleOf(day.sectionId)}
                </li>
              ))}
            </PreviewList>
          )}
          {shown.unscheduledDays.length > 0 && <p className="text-sm text-muted-foreground">{t("unscheduledKeeps")}</p>}
          {shown.createdDays.length > 0 && (
            <PreviewList icon={CalendarPlusIcon} title={t("created", { count: shown.createdDays.length })}>
              {shown.createdDays.map((day) => <li key={day.date}>{dates.day(day.date)}</li>)}
            </PreviewList>
          )}
          {nothingMoves && <p className="text-sm text-muted-foreground">{t("nothingMoves")}</p>}
          {problemNote}
        </DialogPanel>
        <DialogFooter>
          <Button disabled={confirm.isPending} size="lg" variant="ghost" onClick={() => setShown(null)}>{t("back")}</Button>
          <Button loading={confirm.isPending || preview.isPending} size="lg" onClick={onConfirm}>{t("confirm")}</Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-4">
        <p className="text-sm">
          <span className="text-muted-foreground">{t("now")}</span>
          {" "}
          {currentLabel}
        </p>
        <form noValidate className="flex flex-col gap-2" id={formId} onSubmit={onSubmit}>
          <FormField error={fieldError ? tDates(fieldError) : undefined} hint={t("hint")} label={t("newDates")}>
            {(props) => (
              <DateRangePicker
                {...props}
                value={range}
                onChange={(value) => {
                  setRange(value);
                  setProblem(null);
                }}
              />
            )}
          </FormField>
          {(range.startDate || range.endDate) && (
            <Button
              className="self-start"
              color="secondary"
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => {
                setRange({ endDate: "", startDate: "" });
                setProblem(null);
              }}
            >
              <CalendarOffIcon aria-hidden="true" />
              {t("clear")}
            </Button>
          )}
        </form>
        {problemNote}
      </DialogPanel>
      <DialogFooter>
        <Button disabled={preview.isPending} size="lg" variant="ghost" onClick={onClose}>{t("cancel")}</Button>
        <Button disabled={unchanged} form={formId} loading={preview.isPending} size="lg" type="submit">{t("preview")}</Button>
      </DialogFooter>
    </>
  );
}

/**
 * Changes the trip's dates in two steps: pick the new dates (or none), then
 * confirm a preview of which days keep their date, which become undated
 * (keeping everything on them) and which empty days are added. The change is
 * applied only at the revision the preview was built from.
 */
export function ChangeDatesDialog({ onOpenChange, open }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { onOpenChange: guard } = useBusyDialog(tripMutations.confirmDateRange().mutationKey);

  return (
    <Dialog open={open} onOpenChange={guard(onOpenChange)}>
      <DialogContent className="sm:max-w-lg">
        {open && <ChangeDatesForm onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
