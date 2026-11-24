import type { TripDocument } from "../schema/trip-document";

/** Counts and window shown in the import preview. Contains no private values. */
export type TripDocumentSummary = {
  title: string,
  travelWindow: TripDocument["travelWindow"],
  countries: TripDocument["countries"],
  days: number,
  undatedSections: number,
  items: number,
  places: number,
  accommodations: number,
  drivingPlans: number,
  carRentals: number,
  todos: number,
  notes: number,
  resources: number,
  privateDetails: number
};

export function summarizeTripDocument(document: TripDocument): TripDocumentSummary {
  return {
    accommodations: document.accommodations.length,
    carRentals: document.carRentals.length,
    countries: document.countries,
    days: document.sections.filter((section) => section.date !== undefined).length,
    drivingPlans: document.drivingPlans.length,
    items: document.sections.reduce((total, section) => total + section.items.length, 0),
    notes: document.planningNotes.length
      + document.sections.reduce((total, section) => total + section.notes.length, 0),
    places: document.places.length,
    privateDetails: document.sensitive.length,
    resources: document.resources.length,
    title: document.title,
    todos: document.todos.length,
    travelWindow: document.travelWindow,
    undatedSections: document.sections.filter((section) => section.date === undefined).length,
  };
}
