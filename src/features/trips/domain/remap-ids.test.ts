import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { UnresolvedReferenceError, collectTripIds, remapTripIds } from "./remap-ids";
import { validateTripDocument } from "./validate-trip-document";

const document = tripDocumentSchema.parse(richTripDocument);

function sequentialIds() {
  let counter = 0;

  return () => `20000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
}

describe("remapTripIds", () => {
  it("gives every record a new id and leaves no old id behind", () => {
    const { document: copy, idMap } = remapTripIds(document, sequentialIds());
    const serialized = JSON.stringify(copy);

    expect(idMap.size).toBe(collectTripIds(document).length);

    for (const oldId of Object.values(ids)) {
      expect(serialized).not.toContain(oldId);
    }
  });

  it("keeps shared references shared inside the copy", () => {
    const { document: copy, idMap } = remapTripIds(document, sequentialIds());
    const copiedLodge = idMap.get(ids.lodge);
    const daysAtLodge = copy.sections.filter((section) => section.accommodationId === copiedLodge);

    expect(copiedLodge).toBeDefined();
    expect(daysAtLodge).toHaveLength(3);
    expect(copy.accommodations[0].id).toBe(copiedLodge);
    expect(copy.sections[1].items[1].placeIds).toEqual([ids.cafeA, ids.cafeB, ids.cafeC].map((id) => idMap.get(id)));
  });

  it("produces a valid document with the same content", () => {
    const { document: copy } = remapTripIds(document, sequentialIds());

    expect(validateTripDocument(copy)).toEqual([]);
    expect(copy.title).toBe(document.title);
    expect(copy.todos.map((todo) => todo.status)).toEqual(document.todos.map((todo) => todo.status));
    expect(copy.sensitive).toHaveLength(document.sensitive.length);
  });

  it("does not change the original", () => {
    const before = JSON.stringify(document);

    remapTripIds(document, sequentialIds());

    expect(JSON.stringify(document)).toBe(before);
  });

  it("refuses a reference that points outside the document", () => {
    const broken = { ...document, todos: [{ ...document.todos[1], sectionId: "30000000-0000-4000-8000-000000000000" }] };

    expect(() => remapTripIds(broken, sequentialIds())).toThrow(UnresolvedReferenceError);
  });
});
