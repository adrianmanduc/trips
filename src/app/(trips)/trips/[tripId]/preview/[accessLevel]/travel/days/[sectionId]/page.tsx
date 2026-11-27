import { TripDayPage } from "@/features/trips/pages/trip-day";

export default async function Page({ params }: PageProps<"/trips/[tripId]/preview/[accessLevel]/travel/days/[sectionId]">) {
  return <TripDayPage sectionId={(await params).sectionId} />;
}
