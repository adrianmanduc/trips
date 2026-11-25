import { downloadSharedTrip } from "@/features/share/server/download";

export async function GET(request: Request, { params }: RouteContext<"/share/[linkId]/download">) {
  return downloadSharedTrip(request, (await params).linkId);
}
