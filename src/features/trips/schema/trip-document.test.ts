import { describe, expect, it } from "vitest";
import { z } from "zod";

import { TRIP_SCHEMA_VERSION, tripDocumentSchema } from "./trip-document";

describe("Trip JSON schema file", () => {
  // Regenerate with `pnpm schema:generate` after changing trip-document.ts.
  it("matches the committed schema file of the current version", async () => {
    const jsonSchema = z.toJSONSchema(tripDocumentSchema, { io: "input", target: "draft-2020-12" });
    const file = `${JSON.stringify({
      ...jsonSchema,
      $id: `https://trips.adrianmanduc.com/schemas/trip.v${TRIP_SCHEMA_VERSION}.schema.json`,
      title: `TRIPS Trip JSON v${TRIP_SCHEMA_VERSION}`,
    }, null, 2)}\n`;

    await expect(file).toMatchFileSnapshot(`../../../../schemas/trip.v${TRIP_SCHEMA_VERSION}.schema.json`);
  });
});
