import { NextResponse } from "next/server";

import { memberTripRoute } from "@/features/trips/server/context";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/**
 * Downloads the canonical Trip JSON, private details included. Workspace
 * members only; share links, sessions and account data are never part of it.
 */
export const GET = routeHandler(
  { ...memberTripRoute, rateLimit: "standard" },
  async ({ context, params }) => {
    const { document, filename } = await context.service.exportTrip(context.viewer, uuidParam(params, "tripId"));

    return new NextResponse(`${JSON.stringify(document, null, 2)}\n`, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Type": "application/json; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  },
);
