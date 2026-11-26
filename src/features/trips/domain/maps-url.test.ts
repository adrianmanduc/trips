import { describe, expect, it } from "vitest";

import { mapsLinkFor, mapsUrlSearchText, parseMapsUrl } from "./maps-url";

describe("parseMapsUrl", () => {
  it("reads the precise pin of a place link over the viewport centre", () => {
    expect(parseMapsUrl(
      "https://www.google.com/maps/place/Lookout/@-44.60,168.10,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d-44.6123!4d168.1234",
    )).toEqual({ coordinates: { lat: -44.6123, lng: 168.1234 } });
  });

  it("reads the viewport centre when there is no pin", () => {
    expect(parseMapsUrl("https://www.google.com/maps/@-36.8485,174.7633,15z")).toEqual({
      coordinates: { lat: -36.8485, lng: 174.7633 },
    });
  });

  it("reads coordinate searches and place ids", () => {
    expect(parseMapsUrl("https://www.google.com/maps/search/?api=1&query=-45.03,168.66&query_place_id=ChIJabcdefghij123")).toEqual({
      coordinates: { lat: -45.03, lng: 168.66 },
      googlePlaceId: "ChIJabcdefghij123",
    });
  });

  it("reads directions destinations", () => {
    expect(parseMapsUrl("https://www.google.com/maps/dir/?api=1&destination=-45.4,167.7")).toEqual({
      coordinates: { lat: -45.4, lng: 167.7 },
    });
  });

  it.each([
    "https://maps.app.goo.gl/AbCdEf123",
    "https://www.google.com/maps/search/?api=1&query=Lake+Town+cafe",
    "https://evil.example/maps/@-36.8,174.7,15z",
    "http://www.google.com/maps/@-36.8,174.7,15z",
    "https://www.google.com/maps/@-136.8,174.7,15z",
    "not a url",
  ])("returns nothing it cannot read safely: %s", (value) => {
    expect(parseMapsUrl(value)).toEqual({});
  });
});

describe("mapsLinkFor", () => {
  it("prefers the place's own Maps link", () => {
    expect(mapsLinkFor({ mapsUrl: "https://maps.google.com/?cid=1", query: "Lodge" })).toBe("https://maps.google.com/?cid=1");
  });

  it("pins the exact place when a Google place id is given", () => {
    expect(mapsLinkFor({ googlePlaceId: "ChIJabcdefghij123", query: "Mirror Lakes" }))
      .toBe("https://www.google.com/maps/search/?api=1&query=Mirror+Lakes&query_place_id=ChIJabcdefghij123");
  });

  it("searches by text otherwise", () => {
    expect(mapsLinkFor({ query: "Mirror Lakes" })).toBe("https://www.google.com/maps/search/?api=1&query=Mirror+Lakes");
  });
});

describe("mapsUrlSearchText", () => {
  it("reads the words a search or place link looks for", () => {
    expect(mapsUrlSearchText("https://www.google.com/maps/search/?api=1&query=Blue+Door+Cafe%2C+Lake+Town")).toBe("Blue Door Cafe, Lake Town");
    expect(mapsUrlSearchText("https://www.google.com/maps/search/Mirror+Lakes/@-44.9,168.0,12z")).toBe("Mirror Lakes");
    expect(mapsUrlSearchText("https://www.google.com/maps/place/Lakeside%20Lodge/data=!3d-44.7!4d169.1")).toBe("Lakeside Lodge");
    expect(mapsUrlSearchText("https://maps.google.com/?q=Harbour+Kitchen")).toBe("Harbour Kitchen");
  });

  it("finds no words in coordinates, place ids, short links or other sites", () => {
    expect(mapsUrlSearchText("https://www.google.com/maps/search/?api=1&query=-44.7,169.1")).toBeUndefined();
    expect(mapsUrlSearchText("https://maps.google.com/?q=place_id:ChIJabcdefghij123")).toBeUndefined();
    expect(mapsUrlSearchText("https://maps.app.goo.gl/abc123")).toBeUndefined();
    expect(mapsUrlSearchText("https://example.com/maps/search/Lodge")).toBeUndefined();
    expect(mapsUrlSearchText("not a link")).toBeUndefined();
  });
});
