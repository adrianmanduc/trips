import { lockShareLink } from "@/features/share/server/unlock";

export async function POST(request: Request, { params }: RouteContext<"/share/[linkId]/lock">) {
  return lockShareLink(request, (await params).linkId);
}
