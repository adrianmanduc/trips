import { describe, expect, it } from "vitest";

import { toCreateTripRequest, validateNewTrip } from "./new-trip";

describe("new trip rules", () => {
  const values = {
    countries: ["NZ", "AU"], endDate: "2030-03-03", name: "Coast", rentsCar: false, startDate: "2030-03-01", timeZone: "UTC",
  };

  it("accepts a dated trip and builds its request", () => {
    expect(validateNewTrip(values)).toEqual({});
    expect(toCreateTripRequest(values, "key")).toEqual({
      countries: ["NZ", "AU"],
      operationKey: "key",
      rentsCar: false,
      timeZone: "UTC",
      title: "Coast",
      travelWindow: { endDate: "2030-03-03", startDate: "2030-03-01" },
    });
  });

  it("accepts a trip without dates", () => {
    const undated = { ...values, endDate: "", startDate: "" };

    expect(validateNewTrip(undated)).toEqual({});
    expect(toCreateTripRequest(undated, "key")).not.toHaveProperty("travelWindow");
  });

  it("sends whether the travellers rent a car", () => {
    expect(toCreateTripRequest({ ...values, rentsCar: true }, "key")).toMatchObject({ rentsCar: true });
  });

  it.each([
    [{ endDate: "2030-02-28" }, { endDate: "endBeforeStart" }],
    [{ endDate: "2031-03-03" }, { endDate: "tooLong" }],
    [{ endDate: "" }, { endDate: "endRequired" }],
    [{ startDate: "" }, { startDate: "startRequired" }],
    [{ name: " " }, { name: "nameRequired" }],
  ])("rejects %o", (change, errors) => {
    expect(validateNewTrip({ ...values, ...change })).toEqual(errors);
  });
});
