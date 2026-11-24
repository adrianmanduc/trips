import { describe, expect, it } from "vitest";

import {
  itemChanges, itemPlaceChanges, itemProblem, itemSaveRenumbers, itemValuesOf, reorderChanges
} from "./item-changes";

import type { TripItem } from "../../schema/trip-document";

const lunch: TripItem = {
  id: "i1",
  links: [{ label: "Menu", url: "https://example.test/menu" }],
  placeIds: ["p1", "p2"],
  state: "tentative",
  timeLabel: "~12:30",
  title: "Lunch",
  type: "meal",
};

describe("itemChanges", () => {
  it("updates only what changed, with the entry's version", () => {
    const values = { ...itemValuesOf(lunch, "d1"), timeLabel: "13:00" };

    expect(itemChanges({
      id: "i1", item: lunch, originalSectionId: "d1", targetItemIds: ["i0", "i1"], values, version: 4,
    })).toEqual([{
      entity: "item", expectedVersion: 4, fields: { timeLabel: "13:00" }, id: "i1", op: "update",
    }]);
  });

  it("moves an entry to the end of another day, renumbering that day", () => {
    const values = { ...itemValuesOf(lunch, "d1"), sectionId: "d2" };
    const changes = itemChanges({
      id: "i1", item: lunch, originalSectionId: "d1", targetItemIds: ["a", "b"], values,
    });

    expect(changes).toEqual([
      { entity: "item", fields: { sortOrder: 0 }, id: "a", op: "update" },
      { entity: "item", fields: { sortOrder: 1 }, id: "b", op: "update" },
      { entity: "item", fields: { sectionId: "d2", sortOrder: 2 }, id: "i1", op: "update" },
    ]);
    expect(itemSaveRenumbers(lunch, "d1", values)).toBe(true);
  });

  it("creates a new entry after the day's last one, with its places", () => {
    const values = {
      ...itemValuesOf(null, "d1"), placeIds: ["p9"], timeLabel: "Evening", title: " Dinner ", type: "meal" as const,
    };

    expect(itemChanges({
      id: "n", item: null, originalSectionId: "d1", targetItemIds: ["a"], values,
    })).toEqual([
      { entity: "item", fields: { sortOrder: 0 }, id: "a", op: "update" },
      {
        entity: "item",
        fields: {
          links: [], sectionId: "d1", sortOrder: 1, timeLabel: "Evening", title: "Dinner", type: "meal",
        },
        id: "n",
        op: "create",
      },
      {
        entity: "itemPlace", itemId: "n", op: "link", placeId: "p9", sortOrder: 0,
      },
    ]);
  });

  it("sends links whole when they change, and place links only when the list changes", () => {
    const values = { ...itemValuesOf(lunch, "d1"), links: [], placeIds: ["p2"] };
    const changes = itemChanges({
      id: "i1", item: lunch, originalSectionId: "d1", targetItemIds: [], values,
    });

    expect(changes[0]).toMatchObject({ fields: { links: [] }, op: "update" });
    expect(changes.slice(1)).toEqual(itemPlaceChanges("i1", ["p1", "p2"], ["p2"]));
  });
});

describe("itemProblem", () => {
  it("needs a title, http(s) links, and a start before an end", () => {
    expect(itemProblem({ ...itemValuesOf(null, "d"), title: "" })).toBe("titleRequired");
    expect(itemProblem({ ...itemValuesOf(null, "d"), links: [{ label: "", url: "ftp://x" }], title: "A" })).toBe("linkInvalid");
    expect(itemProblem({ ...itemValuesOf(null, "d"), endTime: "10:00", title: "A" })).toBe("endWithoutStart");
    expect(itemProblem({ ...itemValuesOf(null, "d"), title: "A" })).toBeNull();
  });
});

describe("reorderChanges", () => {
  it("renumbers every entry of the day in its new order", () => {
    expect(reorderChanges(["b", "a"])).toEqual([
      { entity: "item", fields: { sortOrder: 0 }, id: "b", op: "update" },
      { entity: "item", fields: { sortOrder: 1 }, id: "a", op: "update" },
    ]);
  });
});
