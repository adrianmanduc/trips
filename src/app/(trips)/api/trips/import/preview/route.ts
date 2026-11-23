import { importPreviewRequestSchema } from "@/features/trips/schema/requests";
import { memberTripRoute } from "@/features/trips/server/context";
import { IMPORT_MAX_BODY_BYTES } from "@/features/trips/server/limits";
import { noStoreJson } from "@/lib/api/responses";
import { routeHandler } from "@/lib/api/route-handler";

/** Validates a Trip JSON file and summarises it, without creating anything. */
export const POST = routeHandler(
  {
    ...memberTripRoute,
    maxBodyBytes: IMPORT_MAX_BODY_BYTES,
    rateLimit: "write",
    schema: importPreviewRequestSchema,
  },
  async ({ context, data }) => noStoreJson({ data: context.service.previewImport(context.viewer, data.document) }),
);
