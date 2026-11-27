import { unlockedLinkLanding } from "@/features/share/pages/share-trip-layout";
import { unlockShareLink } from "@/features/share/server/unlock";

export async function POST(request: Request, { params }: RouteContext<"/share/[linkId]/unlock">) {
  return unlockShareLink(request, (await params).linkId, undefined, unlockedLinkLanding);
}
