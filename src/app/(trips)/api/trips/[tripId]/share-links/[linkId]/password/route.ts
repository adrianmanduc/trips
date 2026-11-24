import { rotateSharePasswordRequestSchema } from "@/features/share/schema/requests";
import { shareLinksRoute } from "@/features/share/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Sets a new password for a link, ending its open sessions. */
export const POST = routeHandler(
  { ...shareLinksRoute, rateLimit: "write", schema: rotateSharePasswordRequestSchema },
  async ({ context, data, params }) => {
    await context.service.setPassword(context.viewer, uuidParam(params, "tripId"), uuidParam(params, "linkId"), data.password);

    return noStoreJson({ data: { updated: true } });
  },
);
