import { importConfirmRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { IMPORT_MAX_BODY_BYTES } from "@/features/trips/server/limits";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";
import { HTTP_STATUS_CODES } from "@/lib/http/http-status-codes";

/** Creates a new trip from a Trip JSON file. Retrying with the same operation key returns the same trip. */
export const POST = routeHandler(
  {
    ...memberTripRoute,
    maxBodyBytes: IMPORT_MAX_BODY_BYTES,
    rateLimit: "write",
    schema: importConfirmRequestSchema,
  },
  async ({ context, data }) => {
    const result = await context.service.confirmImport(context.viewer, data.document, data.operationKey);

    return noStoreJson({ data: result }, { status: HTTP_STATUS_CODES.CREATED });
  },
);
