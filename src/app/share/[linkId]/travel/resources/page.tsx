import { requireResources } from "@/features/share/pages/share-trip-layout";
import { TripResourcesPage } from "@/features/trips/pages/trip-guides";

/** Resources exist for Full trip viewers only; Highlights viewers get the not-found page. */
export default async function Page({ params }: PageProps<"/share/[linkId]/travel/resources">) {
  await requireResources((await params).linkId);

  return <TripResourcesPage />;
}
