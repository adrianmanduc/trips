import { describe, expect, it, vi } from "vitest";

import { PLACES_FIELD_MASKS, PlacesLookupError, createPlacesLookup } from "./places-lookup";

vi.mock("server-only", () => ({}));

const token = "40000000-0000-4000-8000-000000000001";
const placeId = "ChIJtestPlaceId0001";

/** A stand-in for Google: answers every call with `body`, and records the calls. */
function google(body: unknown, status = 200) {
  const fetcher = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status }));

  const claim = vi.fn(async () => true);

  return { claim, fetcher, lookup: createPlacesLookup({ apiKey: "test-key", claim, fetcher: fetcher as unknown as typeof fetch }) };
}

const callOf = (fetcher: ReturnType<typeof google>["fetcher"], index = 0) => {
  const [url, init] = fetcher.mock.calls[index];

  return {
    body: init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : undefined,
    headers: init?.headers as Record<string, string>,
    method: init?.method,
    url: String(url),
  };
};

describe("places lookup", () => {
  it("only ever asks Google for fields of the free and the cheapest tiers", () => {
    // Adding a field here can move every call to a dearer price: check Google's price list first.
    expect(PLACES_FIELD_MASKS).toEqual({
      find: "places.id",
      locate: "id,location,formattedAddress",
      suggest: "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat.mainText.text,"
        + "suggestions.placePrediction.structuredFormat.secondaryText.text",
    });
    expect(JSON.stringify(PLACES_FIELD_MASKS)).not.toMatch(/displayName/i);
  });

  it("finds a place id with an ids-only text search", async () => {
    const { fetcher, lookup } = google({ places: [{ id: placeId }] });

    expect(await lookup.find("Blue Door Cafe, Lake Town", "NZ")).toBe(placeId);

    const call = callOf(fetcher);

    expect(call.url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(call.headers["X-Goog-FieldMask"]).toBe("places.id");
    expect(call.body).toEqual({ pageSize: 1, regionCode: "NZ", textQuery: "Blue Door Cafe, Lake Town" });
    expect(await google({}).lookup.find("Nowhere")).toBeNull();
  });

  it("locates a place by id, with the session's token and the key in a header only", async () => {
    const { fetcher, lookup } = google({ formattedAddress: "1 Lake Road", id: placeId, location: { latitude: -44.7, longitude: 169.1 } });

    expect(await lookup.locate(placeId, token)).toEqual({
      address: "1 Lake Road", googlePlaceId: placeId, position: { lat: -44.7, lng: 169.1 },
    });

    const call = callOf(fetcher);

    expect(call.method).toBe("GET");
    expect(call.url).toBe(`https://places.googleapis.com/v1/places/${placeId}?sessionToken=${token}`);
    expect(call.url).not.toContain("test-key");
    expect(call.headers["X-Goog-Api-Key"]).toBe("test-key");
    expect(call.headers["X-Goog-FieldMask"]).toBe("id,location,formattedAddress");
  });

  it("finds nothing for an unknown place, a malformed id or an answer without coordinates", async () => {
    expect(await google({}, 404).lookup.locate(placeId)).toBeNull();
    // An id Google won't take (400) is an unknown place, not an outage.
    expect(await google({ error: { status: "INVALID_ARGUMENT" } }, 400).lookup.locate(placeId)).toBeNull();
    expect(await google({ id: placeId }).lookup.locate(placeId)).toBeNull();

    const malformed = google({});

    expect(await malformed.lookup.locate("../secret")).toBeNull();
    expect(malformed.fetcher).not.toHaveBeenCalled();
  });

  it("suggests places inside the trip's countries, nearest first", async () => {
    const { fetcher, lookup } = google({
      suggestions: [
        { placePrediction: { placeId, structuredFormat: { mainText: { text: "Blue Door Cafe" }, secondaryText: { text: "Lake Town" } } } },
        { placePrediction: { placeId: "ChIJtestPlaceId0002", structuredFormat: { mainText: { text: "Blue Door Bar" } } } },
        { queryPrediction: { text: { text: "blue door" } } },
      ],
    });

    expect(await lookup.suggest({
      countries: ["NZ"], near: { lat: -44.7, lng: 169.1 }, sessionToken: token, text: " blue door ",
    })).toEqual([
      { detail: "Lake Town", googlePlaceId: placeId, name: "Blue Door Cafe" },
      { googlePlaceId: "ChIJtestPlaceId0002", name: "Blue Door Bar" },
    ]);
    expect(callOf(fetcher).body).toEqual({
      includedRegionCodes: ["NZ"],
      input: "blue door",
      locationBias: { circle: { center: { latitude: -44.7, longitude: 169.1 }, radius: 50_000 } },
      sessionToken: token,
    });
  });

  it("does not spend a request on input too short to find anything", async () => {
    const { fetcher, lookup } = google({});

    expect(await lookup.suggest({ countries: [], sessionToken: token, text: "bl" })).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("counts every request before it is sent, by its kind", async () => {
    const { claim, fetcher, lookup } = google({ places: [{ id: placeId }] });

    await lookup.find("Blue Door Cafe");
    await lookup.locate(placeId);
    await lookup.suggest({ countries: [], sessionToken: token, text: "blue door" });

    expect(claim.mock.calls).toEqual([["place_find"], ["place_locate"], ["place_suggest"]]);
    expect(fetcher).toHaveBeenCalledTimes(3);
    // Each count was taken before its request went out.
    expect(claim.mock.invocationCallOrder[2]).toBeLessThan(fetcher.mock.invocationCallOrder[2]);
  });

  it("sends nothing to Google once the application's cap is reached", async () => {
    const fetcher = vi.fn();
    const lookup = createPlacesLookup({ apiKey: "test-key", claim: async () => false, fetcher: fetcher as unknown as typeof fetch });

    await expect(lookup.find("x")).rejects.toEqual(new PlacesLookupError("limit"));
    await expect(lookup.locate(placeId)).rejects.toEqual(new PlacesLookupError("limit"));
    await expect(lookup.suggest({ countries: [], sessionToken: token, text: "blue door" })).rejects.toEqual(new PlacesLookupError("limit"));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("does not count what is never sent", async () => {
    const { claim, lookup } = google({});

    await lookup.locate("not a place id");
    await lookup.suggest({ countries: [], sessionToken: token, text: "bl" });

    expect(claim).not.toHaveBeenCalled();
  });

  it("reports a missing key, a refusal and a failure without Google's own words", async () => {
    await expect(createPlacesLookup({ apiKey: "", claim: async () => true }).find("x")).rejects.toEqual(new PlacesLookupError("not_configured"));
    await expect(google({ error: { message: "project 123 denied" } }, 403).lookup.find("x")).rejects.toEqual(new PlacesLookupError("refused"));
    await expect(google({}, 429).lookup.find("x")).rejects.toEqual(new PlacesLookupError("refused"));
    await expect(google({}, 500).lookup.find("x")).rejects.toEqual(new PlacesLookupError("failed"));

    const offline = createPlacesLookup({
      apiKey: "test-key", claim: async () => true, fetcher: (async () => { throw new Error("offline"); }) as unknown as typeof fetch,
    });

    await expect(offline.find("x")).rejects.toEqual(new PlacesLookupError("failed"));
  });
});
