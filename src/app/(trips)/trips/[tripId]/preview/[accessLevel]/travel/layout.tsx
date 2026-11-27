import { TripPreviewLayout } from "@/features/share/pages/trip-preview";

import type { Metadata } from "next";

export const metadata: Metadata = { robots: { follow: false, index: false } };

export default async function Layout({ children, params }: LayoutProps<"/trips/[tripId]/preview/[accessLevel]/travel">) {
  const { accessLevel, tripId } = await params;

  return <TripPreviewLayout accessLevel={accessLevel} tripId={tripId}>{children}</TripPreviewLayout>;
}
