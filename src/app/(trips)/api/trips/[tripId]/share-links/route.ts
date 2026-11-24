import { createShareLinkRequestSchema } from "@/features/share/schema/requests";
import { shareLinksRoute } from "@/features/share/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";

/** The trip's share links for its planners (never their passwords). */
export const GET = routeHandler(
  { ...shareLinksRoute, rateLimit: "standard" },
  async ({ context, params }) =>
    noStoreJson({ data: await context.service.list(context.viewer, uuidParam(params, "tripId")) }),
);

/** Creates a share link that works at once, with its password. */
export const POST = routeHandler(
  { ...shareLinksRoute, rateLimit: "write", schema: createShareLinkRequestSchema },
  async ({ context, data, params }) => {
    const result = await context.service.create(context.viewer, uuidParam(params, "tripId"), data);

    return noStoreJson({ data: result }, { status: HTTP_STATUS_CODES.CREATED });
  },
);
