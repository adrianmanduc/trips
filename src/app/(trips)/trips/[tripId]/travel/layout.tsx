import { TripLayout } from "@/features/trips/pages/trip-layout";

import type { Metadata } from "next";

export const metadata: Metadata = { robots: { follow: false, index: false } };

export default async function Layout({ children, params }: LayoutProps<"/trips/[tripId]/travel">) {
  return <TripLayout layout="travel" tripId={(await params).tripId}>{children}</TripLayout>;
}
