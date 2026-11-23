import { describe, expect, it } from "vitest";
import { z } from "zod";

import { tripDocumentSchema } from "./trip-document";

describe("Trip JSON schema file", () => {
  // Regenerate with `pnpm schema:generate` after changing trip-document.ts.
  it("matches the committed schemas/trip.v1.schema.json", async () => {
    const jsonSchema = z.toJSONSchema(tripDocumentSchema, { io: "input", target: "draft-2020-12" });
    const file = `${JSON.stringify({
      ...jsonSchema,
      $id: "https://trips.adrianmanduc.com/schemas/trip.v1.schema.json",
      title: "TRIPS Trip JSON v1",
    }, null, 2)}\n`;

    await expect(file).toMatchFileSnapshot("../../../../schemas/trip.v1.schema.json");
  });
});
