import {
  CompassIcon, MountainIcon, PalmtreeIcon, PlaneIcon, TentIcon, TrainFrontIcon
} from "lucide-react";

import { cn } from "@/utils/styles";

/**
 * The icons a trip can show. Trips use `plane` until they can choose one;
 * storing a key from this list (not an icon component) keeps that change to
 * one column and a picker.
 */
export const TRIP_ICONS = {
  compass: CompassIcon,
  mountain: MountainIcon,
  palmtree: PalmtreeIcon,
  plane: PlaneIcon,
  tent: TentIcon,
  train: TrainFrontIcon,
} as const;

export type TripIconName = keyof typeof TRIP_ICONS;

/** A trip's icon on a soft brand tile. Decorative: the trip's name says what it is. */
export function TripIcon({ className, name = "plane" }: { name?: TripIconName, className?: string }) {
  const Icon = TRIP_ICONS[name];

  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-subtle text-brand-text", className)}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}
