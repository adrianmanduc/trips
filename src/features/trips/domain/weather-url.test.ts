import { describe, expect, it } from "vitest";

import { weatherLinkFor } from "./weather-url";

describe("weatherLinkFor", () => {
  it("opens Windy at the place's coordinates", () => {
    expect(weatherLinkFor({ coordinates: { lat: -44.6712, lng: 167.9254 }, name: "Milford Sound" }))
      .toBe("https://www.windy.com/-44.671/167.925?-44.671,167.925,10");
  });

  it("searches the place's weather by name when it has no coordinates", () => {
    expect(weatherLinkFor({ locality: "Canterbury", name: "Lake Tekapo" }))
      .toBe("https://www.google.com/search?q=weather+Lake+Tekapo+Canterbury");
  });

  it("does not repeat a town that is both the name and the locality", () => {
    expect(weatherLinkFor({ locality: "Rotorua", name: "Rotorua" }))
      .toBe("https://www.google.com/search?q=weather+Rotorua");
  });
});
