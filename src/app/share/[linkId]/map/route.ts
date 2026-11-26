import { openSharedMap } from "@/features/share/server/map";

export async function POST(request: Request, { params }: RouteContext<"/share/[linkId]/map">) {
  return openSharedMap(request, (await params).linkId);
}
