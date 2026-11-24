import { describe, expect, it } from "vitest";

import {
  bookingChanges, bookingValuesOf, categoryChanges, categoryValuesOf, noteChanges, noteValuesOf, resourceChanges, resourceKindFor,
  resourceProblem, resourceValuesOf, todoChanges, todoValuesOf
} from "./planning-changes";
import {
  newPrivateDetail, privateDetailChanges, privateDetailProblem, privateDetailValuesOf, privateFields
} from "./private-details";

import type {
  TripNote, TripSensitive, TripTodo
} from "../../schema/trip-document";

describe("bookings", () => {
  it("adds a booking after the day's others, renumbering them", () => {
    expect(bookingChanges({
      booking: null, dayBookingIds: ["b1", "b2"], id: "b3", sectionId: "d1", values: { ...bookingValuesOf(null), name: "Cruise" },
    })).toEqual([
      { entity: "bookingItem", fields: { sortOrder: 0 }, id: "b1", op: "update" },
      { entity: "bookingItem", fields: { sortOrder: 1 }, id: "b2", op: "update" },
      {
        entity: "bookingItem", fields: { name: "Cruise", sectionId: "d1", sortOrder: 2, status: "pending" }, id: "b3", op: "create",
      },
    ]);
  });
});

describe("notes", () => {
  const note: TripNote = {
    id: "n1", kind: "tip", text: "Fuel up", visibility: "private",
  };

  it("moves a day note under an entry and shares it", () => {
    expect(noteChanges({
      id: "n1", note, sectionId: "d1", sortOrder: 0, values: { ...noteValuesOf(note), itemId: "i1", shareable: true }, version: 2,
    })).toEqual([{
      entity: "note", expectedVersion: 2, fields: { itemId: "i1", visibility: "shareable" }, id: "n1", op: "update",
    }]);
  });

  it("creates a trip-wide planning note without a day", () => {
    expect(noteChanges({
      id: "n2", note: null, sectionId: null, sortOrder: 4, values: { ...noteValuesOf(null), kind: "decision", text: "No red-eyes" },
    })).toEqual([{
      entity: "note", fields: { kind: "decision", sortOrder: 4, text: "No red-eyes", visibility: "private" }, id: "n2", op: "create",
    }]);
  });
});

describe("to-dos and categories", () => {
  const todo: TripTodo = {
    id: "t1", sectionId: "d1", status: "open", title: "Book cruise", visibility: "private",
  };

  it("makes a day's to-do trip-wide in a category", () => {
    expect(todoChanges({
      id: "t1", sortOrder: 0, todo, values: { ...todoValuesOf(todo), categoryId: "c1", sectionId: "" },
    })).toEqual([{
      entity: "todo", fields: { categoryId: "c1", sectionId: null }, id: "t1", op: "update",
    }]);
  });

  it("starts a new to-do on the day it's added from", () => {
    expect(todoValuesOf(null, { sectionId: "d2" }).sectionId).toBe("d2");
  });

  it("adds a category at the end, renumbering the others", () => {
    expect(categoryChanges({
      category: null, categoryIds: ["c1"], id: "c2", values: { ...categoryValuesOf(null), title: "On the road" },
    })).toEqual([
      { entity: "todoCategory", fields: { sortOrder: 0 }, id: "c1", op: "update" },
      {
        entity: "todoCategory", fields: { sortOrder: 1, title: "On the road", urgent: false }, id: "c2", op: "create",
      },
    ]);
  });
});

describe("resources", () => {
  it("needs an https link and tells Drive links apart", () => {
    expect(resourceProblem({ ...resourceValuesOf(null), title: "Tickets", url: "http://example.test" })).toBe("urlInvalid");
    expect(resourceKindFor("https://drive.google.com/drive/folders/x")).toBe("google_drive");
    expect(resourceKindFor("https://example.test")).toBe("link");
  });

  it("adds a resource at the end", () => {
    const changes = resourceChanges({
      id: "r2", resource: null, resourceIds: ["r1"], values: { ...resourceValuesOf(null), title: "Tickets", url: "https://example.test/t" },
    });

    expect(changes.at(-1)).toEqual({
      entity: "resource",
      fields: {
        kind: "link", sortOrder: 1, title: "Tickets", url: "https://example.test/t", visibility: "private",
      },
      id: "r2",
      op: "create",
    });
  });
});

describe("private details", () => {
  const price: TripSensitive = {
    category: "price", fields: { amount: 420, currency: "NZD" }, id: "p1", target: { id: "h1", type: "accommodation" },
  };
  const reference: TripSensitive = {
    category: "booking_reference", fields: { reference: "ABC123" }, id: "p2", target: { id: "h1", type: "accommodation" },
  };

  it("checks each category's required fields", () => {
    expect(privateDetailProblem({ ...newPrivateDetail("price"), amount: "12,50", currency: "nz" })).toBe("currencyInvalid");
    expect(privateFields({ ...newPrivateDetail("price"), amount: "12,50", currency: "nzd" })).toEqual({ amount: 12.5, currency: "NZD" });
    expect(privateDetailProblem(newPrivateDetail("booking_reference"))).toBe("referenceRequired");
    expect(privateDetailProblem({ ...newPrivateDetail("personal"), label: "Passport" })).toBe("valueRequired");
  });

  it("creates, replaces and deletes a record's details, with its target", () => {
    const before = [price, reference].map(privateDetailValuesOf);
    const added = { ...newPrivateDetail("private_note"), text: "Ask for a quiet room" };
    const after = [{ ...before[0], amount: "450" }, added];

    expect(privateDetailChanges({
      after, before, target: { id: "h1", type: "accommodation" }, versionOf: (id) => (id === "p2" ? 3 : undefined),
    })).toEqual([
      {
        entity: "privateDetail", expectedVersion: 3, id: "p2", op: "delete",
      },
      {
        entity: "privateDetail",
        fields: {
          accommodationId: "h1", category: "price", fields: { amount: 450, currency: "NZD" }, sortOrder: 0,
        },
        id: "p1",
        op: "update",
      },
      {
        entity: "privateDetail",
        fields: {
          accommodationId: "h1", category: "private_note", fields: { text: "Ask for a quiet room" }, sortOrder: 1,
        },
        id: added.id,
        op: "create",
      },
    ]);
  });

  it("changes nothing when the details are as loaded", () => {
    const before = [price].map(privateDetailValuesOf);

    expect(privateDetailChanges({
      after: before, before, target: { id: "h1", type: "accommodation" }, versionOf: () => undefined,
    })).toEqual([]);
  });
});
