import { requireFullTrip } from "@/features/share/pages/share-trip-layout";
import { TripBudgetPage } from "@/features/trips/pages/trip-guides";

/** The budget is the trip's costs, which only Full trip viewers hold; Highlights viewers get the not-found page. */
export default async function Page({ params }: PageProps<"/share/[linkId]/travel/budget">) {
  await requireFullTrip((await params).linkId);

  return <TripBudgetPage />;
}
