import { BudgetView } from "../components/views/guides/budget-view";
import { DrivingView } from "../components/views/guides/driving-view";
import { HotelsView } from "../components/views/guides/hotels-view";
import { ItineraryView } from "../components/views/guides/itinerary-view";
import { MapView } from "../components/views/guides/map-view";
import { ResourcesView } from "../components/views/guides/resources-view";
import { RestaurantsView } from "../components/views/guides/restaurants-view";
import { TodosView } from "../components/views/guides/todos-view";
import { SettingsView } from "../components/views/settings-view";

import type { ReactNode } from "react";

/* The trip's guide pages, the same in both layouts (`/trips/<id>/{plan,travel}/<guide>`). */

export function TripItineraryPage() {
  return <ItineraryView />;
}

export function TripMapPage() {
  return <MapView />;
}

export function TripHotelsPage() {
  return <HotelsView />;
}

export function TripRestaurantsPage() {
  return <RestaurantsView />;
}

export function TripDrivingPage() {
  return <DrivingView />;
}

export function TripTodosPage() {
  return <TodosView />;
}

export function TripBudgetPage() {
  return <BudgetView />;
}

export function TripResourcesPage() {
  return <ResourcesView />;
}

/** Settings; `shareLinks` is the share-link card, composed in by the route so trips never depends on sharing. */
export function TripSettingsPage({ shareLinks }: { shareLinks?: ReactNode }) {
  return <SettingsView shareLinks={shareLinks} />;
}
