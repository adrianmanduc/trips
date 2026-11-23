import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";

import commonMessages from "../../../messages/en/common.json";

import { DateRangePicker } from "./date-range-picker";

function renderPicker(value: { startDate: string, endDate: string }) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ common: commonMessages }} timeZone="UTC">
      <DateRangePicker value={value} onChange={() => undefined} />
    </NextIntlClientProvider>,
  );
}

afterEach(cleanup);

describe("DateRangePicker", () => {
  it("shows the range and its length, counting both ends", () => {
    renderPicker({ endDate: "2027-02-13", startDate: "2027-01-19" });

    expect(screen.getByRole("button").textContent).toBe("Jan 19 – Feb 13, 202726 days");
  });

  it("calls a single day one day", () => {
    renderPicker({ endDate: "2027-01-19", startDate: "2027-01-19" });

    expect(screen.getByText("1 day")).not.toBeNull();
  });

  it("shows no length until both days are picked", () => {
    renderPicker({ endDate: "", startDate: "2027-01-19" });

    expect(screen.queryByText(/days?$/)).toBeNull();
  });
});
