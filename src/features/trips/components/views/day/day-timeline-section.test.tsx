import {
  cleanup, fireEvent, render, screen
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import {
  afterEach, describe, expect, it
} from "vitest";

import commonMessages from "../../../../../../messages/en/common.json";
import tripsMessages from "../../../../../../messages/en/trips.json";
import { describeDayDetail } from "../../../domain/day-detail";
import { RICH_TRIP_IDS as ids, richTripDocument } from "../../../fixtures/rich-trip";
import { tripDocumentSchema } from "../../../schema/trip-document";

import { DayTimelineSection } from "./day-timeline-section";

const parsed = tripDocumentSchema.parse(richTripDocument);
// Day 1 with one optional entry, so there is something to fade.
const trip = {
  ...parsed,
  sections: parsed.sections.map((section) => (section.id === ids.day1
    ? { ...section, items: section.items.map((item) => (item.id === ids.drive ? { ...item, priority: "optional" as const } : item)) }
    : section)),
};

function renderTimeline() {
  const detail = describeDayDetail(trip, ids.day1);

  render(
    <NextIntlClientProvider locale="en" messages={{ common: commonMessages, trips: tripsMessages }} timeZone="UTC">
      {detail && <DayTimelineSection detail={detail} />}
    </NextIntlClientProvider>,
  );
}

const entry = (title: string) => screen.getByRole("heading", { level: 3, name: title }).closest("li");

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("DayTimelineSection", () => {
  it("fades flexible and optional entries while must-sees are highlighted, and remembers the choice", () => {
    renderTimeline();

    expect(entry("Drive to Lake Town")?.className).not.toContain("opacity-60");

    fireEvent.click(screen.getByRole("switch", { name: "Highlight must-sees" }));

    expect(entry("Drive to Lake Town")?.className).toContain("opacity-60");
    expect(entry("Flight to the coast")?.className).not.toContain("opacity-60");
    expect(window.localStorage.getItem("trips.highlightMustSees")).toBe("1");

    cleanup();
    renderTimeline();
    expect(entry("Drive to Lake Town")?.className).toContain("opacity-60");
  });
});
