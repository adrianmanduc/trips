import { updateShareLinkRequestSchema } from "@/features/share/schema/requests";
import { shareLinksRoute } from "@/features/share/server/context";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { uuidParam } from "@/lib/api/validate";

/** Renames a link, changes its level or switches it on or off (the last two end open sessions). */
export const PATCH = routeHandler(
  { ...shareLinksRoute, rateLimit: "write", schema: updateShareLinkRequestSchema },
  async ({ context, data, params }) => {
    await context.service.update(context.viewer, uuidParam(params, "tripId"), uuidParam(params, "linkId"), data);

    return noStoreJson({ data: { updated: true } });
  },
);

/** Deletes a link; anyone holding it sees the same "unavailable" page as for any unknown link. */
export const DELETE = routeHandler(
  { ...shareLinksRoute, rateLimit: "write" },
  async ({ context, params }) => {
    await context.service.remove(context.viewer, uuidParam(params, "tripId"), uuidParam(params, "linkId"));

    return noStoreJson({ data: { deleted: true } });
  },
);
