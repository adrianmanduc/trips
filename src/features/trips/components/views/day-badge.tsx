import { cn } from "@/utils/styles";

type DayBadgeProps = {
  /** The day number shown inside; null (an undated section) shows a dot. */
  number: number | null,
  /** Today's disc is solid Sky, so it stands out from the soft sky row behind it. */
  isToday?: boolean,
  className?: string
};

/**
 * A day's number on a quiet outlined disc that reads on the page and on cards; today's is solid Sky, the one
 * coloured day in the list (undated sections get a dot). Decorative: the text beside it names the day. Day colours
 * (`--day-*`) are kept for the map, not used here.
 */
export function DayBadge({ className, isToday = false, number }: DayBadgeProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
        isToday ? "bg-brand text-brand-foreground" : "bg-card ring-1 ring-border ring-inset",
        number === null ? "text-muted-foreground" : !isToday && "text-foreground",
        className,
      )}
    >
      {number ?? "·"}
    </span>
  );
}
