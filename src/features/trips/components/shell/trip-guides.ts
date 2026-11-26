import {
  BedDoubleIcon, CarFrontIcon, FolderOpenIcon, LayoutListIcon, ListChecksIcon, ListOrderedIcon, MapPinnedIcon, UtensilsIcon
} from "lucide-react";

import type { TripView } from "../../domain/trip-days";
import type { LucideIcon } from "lucide-react";

export type TripGuide = "summary" | "map" | "itinerary" | "accommodations" | "driving" | "restaurants" | "todos" | "resources";

type GuideSpec = { key: TripGuide, page: string, icon: LucideIcon };

const GUIDES: readonly GuideSpec[] = [
  { icon: LayoutListIcon, key: "summary", page: "" },
  { icon: MapPinnedIcon, key: "map", page: "map" },
  { icon: ListOrderedIcon, key: "itinerary", page: "itinerary" },
  { icon: BedDoubleIcon, key: "accommodations", page: "accommodations" },
  { icon: CarFrontIcon, key: "driving", page: "driving" },
  { icon: UtensilsIcon, key: "restaurants", page: "restaurants" },
  { icon: ListChecksIcon, key: "todos", page: "todos" },
  { icon: FolderOpenIcon, key: "resources", page: "resources" },
];

/**
 * The guide pages this viewer can open. Resources exist only in the complete
 * trip (members and Full trip links); the shareable view has none, so the
 * entry is absent rather than empty. The Driving guide exists only for a trip
 * that uses a rental car (`rentsCar`).
 */
export function guidesFor(trip: TripView): readonly GuideSpec[] {
  return GUIDES.filter((guide) => (guide.key !== "resources" || "resources" in trip) && (guide.key !== "driving" || trip.rentsCar));
}
