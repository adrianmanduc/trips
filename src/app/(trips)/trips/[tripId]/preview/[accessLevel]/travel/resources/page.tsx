import { requireFullPreview } from "@/features/share/pages/trip-preview";
import { TripResourcesPage } from "@/features/trips/pages/trip-guides";

/** Resources are part of the complete trip only; a Highlights preview gets the not-found page, as its viewers do. */
export default async function Page({ params }: PageProps<"/trips/[tripId]/preview/[accessLevel]/travel/resources">) {
  requireFullPreview((await params).accessLevel);

  return <TripResourcesPage />;
}
