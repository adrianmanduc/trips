"use client";

import { CalendarIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { daysBetween } from "@/utils/calendar-dates";
import { cn } from "@/utils/styles";

import type { ComponentProps } from "react";
import type { DateRange } from "react-day-picker";

/** A range of calendar dates as `YYYY-MM-DD` strings; empty strings mean "not chosen". */
export type DateRangeValue = { startDate: string, endDate: string };

/** `YYYY-MM-DD` to a local Date at noon (noon never crosses a day boundary). */
function toDate(value: string): Date | undefined {
  if (!value) {
    return undefined;
  }

  const [year, month, day] = value.split("-").map(Number);

  return new Date(year, month - 1, day, 12);
}

/** A local Date back to `YYYY-MM-DD`. */
function toIsoDate(date: Date | undefined): string {
  if (!date) {
    return "";
  }

  const pad = (part: number) => String(part).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

type DateRangePickerProps = Omit<ComponentProps<"button">, "value" | "onChange"> & {
  value: DateRangeValue,
  onChange: (value: DateRangeValue) => void,
  /** Earliest selectable date, `YYYY-MM-DD`. */
  min?: string
};

/**
 * Picks a first and last day in one calendar. The trigger looks like a form
 * field and takes the field props (`id`, `aria-*`), so a `<label>` points at
 * it. Values are calendar dates, never instants, so time zones cannot shift
 * them.
 */
export function DateRangePicker({
  className, min, onChange, value, ...triggerProps
}: DateRangePickerProps) {
  const t = useText("common.datePicker");
  const dates = useCalendarDates();
  const [open, setOpen] = useState(false);
  const from = toDate(value.startDate);
  const to = toDate(value.endDate);
  const isPickingEnd = Boolean(from && !to);
  // Inclusive: 19 Jan to 13 Feb is 26 days (and 25 nights).
  const days = value.startDate && value.endDate ? daysBetween(value.startDate, value.endDate) + 1 : null;

  const label = value.startDate && value.endDate
    ? dates.range(value.startDate, value.endDate)
    : value.startDate ? dates.date(value.startDate) : null;

  const onSelect = (range: DateRange | undefined) => {
    onChange({ endDate: toIsoDate(range?.to), startDate: toIsoDate(range?.from) });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={(
          <button
            {...triggerProps}
            className={cn(
              `
                flex h-10 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-start
                text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-2
                focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20
                data-popup-open:border-ring sm:h-9 sm:text-sm
              `,
              className,
            )}
            type="button"
          />
        )}
      >
        <CalendarIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className={cn("min-w-0 truncate", !label && "text-muted-foreground")}>{label ?? t("rangePlaceholder")}</span>
        {days !== null && (
          // The length confirms the range at a glance: an off-by-a-month pick shows up as "57 days".
          <span className="ms-auto shrink-0 rounded-full bg-brand-subtle px-2 py-0.5 text-xs font-medium whitespace-nowrap text-brand-text">
            {t("length", { days })}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-3 p-3">
        <Calendar
          autoFocus
          defaultMonth={from ?? new Date()}
          disabled={min ? { before: toDate(min) as Date } : undefined}
          mode="range"
          selected={{ from, to }}
          onSelect={onSelect}
        />
        <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {isPickingEnd && t("pickEnd")}
            {days !== null && (
              <span className="font-medium text-foreground">{t("lengthWithNights", { days, nights: days - 1 })}</span>
            )}
          </p>
          <div className="flex gap-2">
            {(from || to) && (
              <Button size="sm" variant="ghost" onClick={() => onChange({ endDate: "", startDate: "" })}>
                {t("clear")}
              </Button>
            )}
            <Button size="sm" onClick={() => setOpen(false)}>{t("done")}</Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
