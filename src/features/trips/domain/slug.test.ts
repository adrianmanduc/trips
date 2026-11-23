import { describe, expect, it } from "vitest";

import { slugify } from "./slug";

describe("slugify", () => {
  it("makes readable slugs", () => {
    expect(slugify("Noua Zeelandă 2027!")).toBe("noua-zeelanda-2027");
    expect(slugify("???")).toBe("trip");
  });
});
