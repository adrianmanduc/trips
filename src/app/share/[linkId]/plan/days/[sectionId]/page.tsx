import { TripDayPage } from "@/features/trips/pages/trip-day";

export default async function Page({ params }: PageProps<"/share/[linkId]/plan/days/[sectionId]">) {
  return <TripDayPage sectionId={(await params).sectionId} />;
}
