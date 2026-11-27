/**
 * Reads coordinates or a Google place id out of a pasted Google Maps link,
 * when the link carries them. Never fetches anything: short links
 * (maps.app.goo.gl) and plain searches yield nothing, and that is fine;
 * nothing in v1 requires coordinates.
 */
export type MapsUrlInfo = {
  coordinates?: { lat: number, lng: number },
  googlePlaceId?: string
};

const NUMBER = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const PAIR = new RegExp(String.raw`^\s*${NUMBER}\s*,\s*${NUMBER}\s*$`);
const AT_PAIR = new RegExp(String.raw`@${NUMBER},${NUMBER}(?:,|$)`);
const DATA_PAIR = new RegExp(String.raw`!3d${NUMBER}!4d${NUMBER}`);
const PLACE_ID = /^[\w-]{10,300}$/;

function isGoogleMapsHost(hostname: string): boolean {
  return /^(www\.)?google\.[a-z.]+$/.test(hostname) || /^maps\.google\.[a-z.]+$/.test(hostname);
}

function toCoordinates(lat: string, lng: string): MapsUrlInfo["coordinates"] {
  const coordinates = { lat: Number(lat), lng: Number(lng) };

  return Number.isFinite(coordinates.lat) && Number.isFinite(coordinates.lng)
    && Math.abs(coordinates.lat) <= 90 && Math.abs(coordinates.lng) <= 180
    ? coordinates
    : undefined;
}

/**
 * A Google Maps link for a place or address: the place's own Maps link when
 * it has one, else a search for the given text (opens the app on phones).
 */
export function mapsLinkFor({ googlePlaceId, mapsUrl, query }: { query: string, mapsUrl?: string, googlePlaceId?: string }): string {
  if (mapsUrl) {
    return mapsUrl;
  }

  // Google's documented search link; a place id pins the exact place, the query is its label.
  const params = new URLSearchParams({ api: "1", query });

  if (googlePlaceId) {
    params.set("query_place_id", googlePlaceId);
  }

  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function parseMapsUrl(value: string): MapsUrlInfo {
  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    return {};
  }

  if (url.protocol !== "https:" || !isGoogleMapsHost(url.hostname)) {
    return {};
  }

  const info: MapsUrlInfo = {};
  const placeId = url.searchParams.get("query_place_id")
    ?? url.searchParams.get("destination_place_id")
    ?? url.searchParams.get("q")?.match(/^place_id:(.+)$/)?.[1];

  if (placeId && PLACE_ID.test(placeId)) {
    info.googlePlaceId = placeId;
  }

  // A precise place pin (!3d…!4d…) beats the map viewport centre (@…).
  const path = decodeURIComponent(url.pathname);
  const pinned = DATA_PAIR.exec(path) ?? DATA_PAIR.exec(url.href);
  const viewport = AT_PAIR.exec(path);
  const query = ["query", "q", "ll", "destination", "center"]
    .map((key) => url.searchParams.get(key))
    .map((param) => (param ? PAIR.exec(param) : null))
    .find(Boolean);

  const match = pinned ?? query ?? viewport;
  const coordinates = match ? toCoordinates(match[1], match[2]) : undefined;

  if (coordinates) {
    info.coordinates = coordinates;
  }

  return info;
}

/**
 * The words a Google Maps link searches for ("Blue Door Cafe, Lake Town"),
 * when it is a search or a place link; coordinates and place ids are not
 * words. Used to look the place up, never fetched.
 */
export function mapsUrlSearchText(value: string): string | undefined {
  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    return undefined;
  }

  if (url.protocol !== "https:" || !isGoogleMapsHost(url.hostname)) {
    return undefined;
  }

  let fromPath: string | undefined;

  try {
    fromPath = /^\/maps\/(?:search|place)\/([^/@]+)/.exec(url.pathname)?.[1];
    fromPath = fromPath && decodeURIComponent(fromPath.replaceAll("+", " "));
  } catch {
    fromPath = undefined;
  }

  const text = [url.searchParams.get("query"), url.searchParams.get("q"), fromPath]
    .map((candidate) => candidate?.trim())
    .find((candidate) => candidate && !PAIR.test(candidate) && !candidate.startsWith("place_id:"));

  return text || undefined;
}
