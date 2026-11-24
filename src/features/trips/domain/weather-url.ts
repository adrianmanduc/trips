/**
 * Where a day's weather place opens its forecast: Windy at the place's
 * coordinates (opens the Windy app on phones), or, for a place without
 * coordinates, a web search for its weather by name. Change the provider
 * here only; nothing else builds weather links.
 */
export function weatherLinkFor(place: { name: string, locality?: string, coordinates?: { lat: number, lng: number } }): string {
  if (place.coordinates) {
    const lat = place.coordinates.lat.toFixed(3);
    const lng = place.coordinates.lng.toFixed(3);

    return `https://www.windy.com/${lat}/${lng}?${lat},${lng},10`;
  }

  const locality = place.locality && place.locality !== place.name ? place.locality : undefined;
  const query = ["weather", place.name, locality].filter(Boolean).join(" ");

  return `https://www.google.com/search?${new URLSearchParams({ q: query }).toString()}`;
}
