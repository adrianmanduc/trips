import { DayView } from "../components/views/day/day-view";

/** `/trips/<id>/plan/days/<sectionId>` and `/trips/<id>/travel/days/<sectionId>`: one day of the trip. */
export function TripDayPage({ sectionId }: { sectionId: string }) {
  return <DayView key={sectionId} sectionId={sectionId} />;
}
