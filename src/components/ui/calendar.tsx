"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import type { ComponentProps } from "react";

const NAV_BUTTON = `
  inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground
  disabled:opacity-40 pointer-coarse:size-11
`;

/**
 * A month calendar in the app's style (react-day-picker underneath, so
 * keyboard navigation and screen-reader labels come built in). Weeks start
 * on Monday. Day cells grow to 44px on touch screens.
 */
function Calendar({ className, classNames, showOutsideDays = true, ...props }: ComponentProps<typeof DayPicker>) {
  const t = useText("common.datePicker");

  return (
    <DayPicker
      // Day and weekday names still come from react-day-picker (English) until a second locale ships.
      className={cn("p-1", className)}
      classNames={{
        button_next: NAV_BUTTON,
        button_previous: NAV_BUTTON,
        caption_label: "text-base font-semibold sm:text-sm",
        day: "group/day relative size-10 p-0 text-center pointer-coarse:size-11",
        day_button: `
          relative z-10 inline-flex size-full items-center justify-center rounded-full text-base font-normal outline-none sm:text-sm
          hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
          group-data-[selected=true]/day:font-semibold
        `,
        disabled: "text-muted-foreground opacity-40",
        hidden: "invisible",
        month: "flex flex-col gap-3",
        month_caption: "flex h-9 items-center justify-center px-10 pointer-coarse:h-11",
        month_grid: "w-full border-collapse",
        months: "relative flex flex-col gap-4 sm:flex-row",
        nav: "absolute inset-x-0 top-0 flex items-center justify-between",
        outside: "text-muted-foreground/60",
        // The range band sits behind the round day buttons.
        range_end: "rounded-e-full bg-brand-subtle [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
        // Middle days are "selected" too; they show the band, not the end-day fill.
        range_middle: "rounded-none bg-brand-subtle [&>button]:rounded-none [&>button]:bg-transparent! [&>button]:text-foreground! [&>button]:hover:bg-brand/15!",
        range_start: "rounded-s-full bg-brand-subtle [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
        root: "relative w-fit",
        selected: "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
        today: "[&>button]:ring-1 [&>button]:ring-brand [&>button]:ring-inset",
        week: "mt-1 flex",
        weekday: "w-10 text-xs font-medium text-muted-foreground pointer-coarse:w-11",
        weekdays: "flex",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => (orientation === "left"
          ? <ChevronLeftIcon aria-hidden="true" className="size-4" />
          : <ChevronRightIcon aria-hidden="true" className="size-4" />),
      }}
      labels={{ labelNext: () => t("nextMonth"), labelPrevious: () => t("previousMonth") }}
      showOutsideDays={showOutsideDays}
      weekStartsOn={1}
      {...props}
    />
  );
}

export { Calendar };
