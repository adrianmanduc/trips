import { ShareLinksCard } from "@/features/share/components/share-links-card";
import { TripSettingsPage } from "@/features/trips/pages/trip-guides";

export default async function Page({ params }: PageProps<"/trips/[tripId]/plan/settings">) {
  return <TripSettingsPage shareLinks={<ShareLinksCard tripId={(await params).tripId} />} />;
}
