import { shareMetadata } from "@/features/share/pages/share-gate";
import { ShareTripLayout } from "@/features/share/pages/share-trip-layout";

export const generateMetadata = shareMetadata;

export default async function Layout({ children, params }: LayoutProps<"/share/[linkId]/travel">) {
  return <ShareTripLayout layout="travel" linkId={(await params).linkId}>{children}</ShareTripLayout>;
}
