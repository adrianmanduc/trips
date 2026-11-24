import { describe, expect, it } from "vitest";

import { itemProblem, itemValuesOf } from "./item-changes";
import { rebaseValue, rebaseValues } from "./rebase";

describe("rebaseValues", () => {
  const base = { links: [] as string[], note: "Quiet room", title: "Lodge" };

  it("keeps this person's edits and takes everything else from the latest record", () => {
    const edited = { ...base, title: "Lakeside Lodge" };
    const latest = { links: ["https://a.test"], note: "Late check-in", title: "Lodge" };

    expect(rebaseValues(base, edited, latest)).toEqual({ links: ["https://a.test"], note: "Late check-in", title: "Lakeside Lodge" });
  });

  it("lets this person's edit win where both changed the same field", () => {
    expect(rebaseValues(base, { ...base, note: "Mine" }, { ...base, note: "Theirs" }).note).toBe("Mine");
  });

  it("treats a whole list as one value", () => {
    expect(rebaseValue(["a"], ["a"], ["a", "b"])).toEqual(["a", "b"]);
    expect(rebaseValue(["a"], [], ["a", "b"])).toEqual([]);
  });
});

describe("itemProblem", () => {
  it("needs a start date for an end date, as the database does", () => {
    expect(itemProblem({
      ...itemValuesOf(null, "d1"), endDate: "2030-03-02", startTime: "09:00", title: "Flight",
    })).toBe("endWithoutStart");
    expect(itemProblem({
      ...itemValuesOf(null, "d1"), endDate: "2030-03-02", startDate: "2030-03-01", title: "Flight",
    })).toBeNull();
  });
});
