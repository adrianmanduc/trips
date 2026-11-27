import { redirectPreviewToToday } from "@/features/share/pages/trip-preview";

export default async function Page({ params }: PageProps<"/trips/[tripId]/preview/[accessLevel]">) {
  const { accessLevel, tripId } = await params;

  return redirectPreviewToToday(tripId, accessLevel);
}
