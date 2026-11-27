import {
  BedDoubleIcon, CloudSunIcon, CoffeeIcon, LandmarkIcon, LayersIcon, MapPinIcon, PlaneIcon, SquareParkingIcon, StarIcon, UtensilsIcon
} from "lucide-react";

import { cn } from "@/utils/styles";

import type { MapPin } from "../../domain/map-pins";
import type { TripView } from "../../domain/trip-days";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

type PlaceKind = TripView["places"][number]["kind"];

/** One icon per kind of place, for pins without a number and for the place card. */
export const PLACE_KIND_ICONS: Record<PlaceKind, LucideIcon> = {
  airport: PlaneIcon,
  attraction: LandmarkIcon,
  cafe: CoffeeIcon,
  lodging: BedDoubleIcon,
  other: MapPinIcon,
  parking: SquareParkingIcon,
  restaurant: UtensilsIcon,
  stop: MapPinIcon,
  weather: CloudSunIcon,
};

const dayColor = (color: number) => `var(--day-${color})`;

/** One day: its colour. Several days: equal slices of each, so the pin shows every day that uses the place. */
function fill(colors: number[]): string {
  if (colors.length === 1) {
    return dayColor(colors[0]);
  }

  const slice = 100 / colors.length;

  return `conic-gradient(${colors.map((color, index) => `${dayColor(color)} ${index * slice}% ${(index + 1) * slice}%`).join(", ")})`;
}

/**
 * A day's colour disc with its number: the map's legend and the place card
 * use the same disc as the pins, so the colours explain themselves.
 */
export function DayColorDisc({ className, color, number }: { color: number | null, number: number | null, className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums",
        color === null ? "bg-muted-foreground text-background" : "text-white",
        className,
      )}
      style={color === null ? undefined : { background: dayColor(color) }}
    >
      {number ?? "·"}
    </span>
  );
}

/** The pin of something being placed: larger than any other and in the brand colour, so it reads as the one to drag. */
/**
 * Several pins too close to tell apart at this zoom, as one: a pill with how
 * many, in the day's colour when they all wear the same one. It is the
 * inverse of a stop (white with a coloured edge, not filled) and carries a
 * stack icon, so its count is never read as a visiting number.
 */
export function MapClusterView({ color, count }: { count: number, color: number | null }) {
  return (
    <span aria-hidden="true" className="flex p-1.5">
      <span
        className={cn(
          "flex h-8 items-center gap-1 rounded-full border-[3px] bg-white ps-2 pe-2.5 text-sm font-bold tabular-nums shadow-md",
          color === null && "border-neutral-700 text-neutral-800",
        )}
        style={color === null ? undefined : { borderColor: dayColor(color), color: dayColor(color) }}
      >
        <LayersIcon className="size-3.5" />
        {count}
      </span>
    </span>
  );
}

export function PlacingPinView() {
  return (
    <span aria-hidden="true" className="flex cursor-grab p-1 active:cursor-grabbing">
      <span
        className={`
          flex size-9 items-center justify-center rounded-full border-2 border-white bg-brand text-brand-foreground shadow-lg ring-2 ring-foreground
          ring-offset-1 ring-offset-background
        `}
      >
        <MapPinIcon className="size-4.5" />
      </span>
    </span>
  );
}

/**
 * A marker as drawn on the map (see `describePin`): the colour is the day,
 * the number the visiting order, the shape the kind of stop. Decorative; the
 * map adapter gives the marker its accessible name.
 */
export function MapPinView({ kind, pin, selected }: { pin: MapPin, kind: PlaceKind, selected: boolean }) {
  const Icon = pin.variant === "stay" ? BedDoubleIcon : PLACE_KIND_ICONS[kind];
  const hollow = pin.variant === "option" && pin.colors.length > 0;
  const neutral = pin.colors.length === 0;
  const small = pin.variant === "support" || pin.variant === "unused";
  const style: CSSProperties | undefined = hollow
    ? { borderColor: dayColor(pin.colors[0]), color: dayColor(pin.colors[0]) }
    : neutral ? undefined : { background: fill(pin.colors) };

  return (
    // The padding widens the tap area to 44px without enlarging the disc.
    <span aria-hidden="true" className={cn("flex", small ? "p-2.5" : "p-1.5")}>
      <span
        className={cn(
          `
            relative flex items-center justify-center rounded-full border-2 text-xs font-bold tabular-nums shadow-md
            transition-transform motion-reduce:transition-none
          `,
          small ? "size-6" : "size-8",
          hollow && "bg-white",
          !hollow && neutral && "border-background text-background",
          !hollow && neutral && (pin.variant === "stay" ? "bg-foreground" : "bg-muted-foreground"),
          !hollow && !neutral && "border-white text-white",
          pin.optional && "border-dashed",
          selected && "scale-125 ring-2 ring-foreground ring-offset-1 ring-offset-background",
        )}
        style={style}
      >
        {pin.label ?? <Icon className={small ? "size-3" : "size-4"} />}
        {pin.mustSee && <StarIcon className="absolute -top-1.5 -right-1.5 size-3.5 fill-brand stroke-white" />}
      </span>
    </span>
  );
}
