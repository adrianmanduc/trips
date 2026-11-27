import { requireFullPreview } from "@/features/share/pages/trip-preview";
import { TripBudgetPage } from "@/features/trips/pages/trip-guides";

/** The budget is part of the complete trip only; a Highlights preview gets the not-found page, as its viewers do. */
export default async function Page({ params }: PageProps<"/trips/[tripId]/preview/[accessLevel]/travel/budget">) {
  requireFullPreview((await params).accessLevel);

  return <TripBudgetPage />;
}
