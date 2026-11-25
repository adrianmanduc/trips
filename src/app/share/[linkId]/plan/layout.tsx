import { shareMetadata } from "@/features/share/pages/share-gate";
import { ShareTripLayout } from "@/features/share/pages/share-trip-layout";

export const generateMetadata = shareMetadata;

export default async function Layout({ children, params }: LayoutProps<"/share/[linkId]/plan">) {
  return <ShareTripLayout layout="plan" linkId={(await params).linkId}>{children}</ShareTripLayout>;
}
