import { redirectToToday } from "@/features/trips/pages/trip-today";

export default async function Page({ params }: PageProps<"/trips/[tripId]/travel/today">) {
  return redirectToToday((await params).tripId);
}
