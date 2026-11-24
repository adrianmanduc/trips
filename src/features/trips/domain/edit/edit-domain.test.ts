import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";

import { detailsWith, weatherPlaceChanges } from "./day-changes";
import { diffFields } from "./diff-fields";
import {
  newHotelChanges, newHotelDraft, newHotelProblem, nightsOfStay
} from "./new-hotel";
import { newPlaceChanges } from "./new-place";
import { issuesFor, toSaveError } from "./save-error";

const httpError = (status: number, data: unknown) => new AxiosError("failed", "ERR", undefined, undefined, {
  config: { headers: new AxiosHeaders() }, data, headers: {}, status, statusText: "",
});

describe("diffFields", () => {
  it("keeps only what changed, clearing emptied fields with null", () => {
    expect(diffFields(
      { pace: "busy", summary: "Old", tags: ["a"], title: "Day" },
      { pace: "", summary: "  New  ", tags: ["a"], title: "Day" },
    )).toEqual({ pace: null, summary: "New" });
  });

  it("treats empty and missing values as the same", () => {
    expect(diffFields({ a: undefined, b: [] as string[] }, { a: "", b: [] })).toEqual({});
  });
});

describe("detailsWith", () => {
  it("replaces a part and drops empty parts so no empty section shows", () => {
    expect(detailsWith(
      { optionalIdeas: ["Sunset"], parking: "Car park" },
      { optionalIdeas: [" ", ""], planB: { text: " Museum ", trigger: "" } },
    )).toEqual({ parking: "Car park", planB: { text: "Museum" } });
  });
});

describe("weatherPlaceChanges", () => {
  it("unlinks removed places and links the rest in their new order", () => {
    expect(weatherPlaceChanges("s", ["a", "b"], ["c", "a"])).toEqual([
      { entity: "sectionWeatherPlace", op: "unlink", placeId: "b", sectionId: "s" },
      {
        entity: "sectionWeatherPlace", op: "link", placeId: "c", sectionId: "s", sortOrder: 0
      },
      {
        entity: "sectionWeatherPlace", op: "link", placeId: "a", sectionId: "s", sortOrder: 1
      },
    ]);
  });

  it("changes nothing when the list is the same", () => {
    expect(weatherPlaceChanges("s", ["a", "b"], ["a", "b"])).toEqual([]);
  });
});

describe("newPlaceChanges", () => {
  it("creates places after the existing ones, keeping a Maps link's coordinates", () => {
    const [change] = newPlaceChanges([{
      id: "p", kind: "weather", mapsUrl: "https://www.google.com/maps/@-44.67,167.92,12z", name: " Milford ",
    }], 5);

    expect(change).toEqual({
      entity: "place",
      fields: {
        coordinateSource: "maps_url", kind: "weather", lat: -44.67, lng: 167.92, mapsUrl: "https://www.google.com/maps/@-44.67,167.92,12z", name: "Milford", sortOrder: 5,
      },
      id: "p",
      op: "create",
    });
  });
});

describe("toSaveError", () => {
  it("reads a conflict, an invalid trip with its issues, and anything else", () => {
    expect(toSaveError(httpError(409, { details: { code: "stale" } }))).toEqual({ kind: "conflict" });
    expect(toSaveError(httpError(422, { details: { code: "invalid_trip", issues: [{ code: "end_before_start", path: "sections[2].title" }] } })))
      .toEqual({ code: "invalid_trip", issues: [{ code: "end_before_start", path: "sections[2].title" }], kind: "invalid" });
    expect(toSaveError(new Error("offline")).kind).toBe("failed");
  });

  it("narrows issues to one record's fields", () => {
    expect(issuesFor([{ code: "x", path: "sections[2].details.planB.text" }, { code: "y", path: "sections[3].title" }], "sections[2]"))
      .toEqual([{ code: "x", path: "details.planB.text" }]);
  });
});

describe("new hotel from a day", () => {
  const days = [
    { date: "2027-01-27", id: "d4" }, { date: "2027-01-28", id: "d5" }, { date: "2027-01-29", id: "d6" }, { id: "ideas" },
  ];

  it("finds the nights of a stay: from check-in up to, not including, check-out", () => {
    expect(nightsOfStay(days, "2027-01-27", "2027-01-29").map((day) => day.id)).toEqual(["d4", "d5"]);
    expect(nightsOfStay(days, "2027-01-29", "2027-01-27")).toEqual([]);
  });

  it("creates the hotel and sets it on the stay's other nights", () => {
    const hotel = {
      area: "Te Anau", checkIn: "2027-01-27", checkOut: "2027-01-29", coverStay: true, id: "h", name: " Marakura ",
    };

    expect(newHotelChanges(hotel, { existingCount: 3, otherNights: [{ id: "d5", version: 2 }] })).toEqual([
      {
        entity: "accommodation",
        fields: {
          area: "Te Anau", checkIn: "2027-01-27", checkOut: "2027-01-29", name: "Marakura", sortOrder: 3
        },
        id: "h",
        op: "create",
      },
      {
        entity: "section", expectedVersion: 2, fields: { accommodationId: "h" }, id: "d5", op: "update",
      },
    ]);
    expect(newHotelChanges({ ...hotel, coverStay: false }, { existingCount: 3, otherNights: [{ id: "d5" }] })).toHaveLength(1);
  });

  it("needs a name and a check-out after check-in", () => {
    expect(newHotelProblem({ ...newHotelDraft("2027-01-27"), name: "" })).toBe("required");
    expect(newHotelProblem({ ...newHotelDraft("2027-01-27"), checkOut: "2027-01-27", name: "A" })).toBe("checkOutBeforeCheckIn");
    expect(newHotelDraft("2027-01-27").checkOut).toBe("2027-01-28");
  });
});
