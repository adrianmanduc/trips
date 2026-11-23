import { describe, expect, it, vi } from "vitest";

import { planDateRangeChange } from "../../domain/date-range";

import { dateRangeOperations } from "./date-range-operations";

vi.mock("server-only", () => ({}));

const sections = [
  { date: null, id: "ideas" },
  { date: "2030-03-01", id: "day-1" },
  { date: "2030-03-02", id: "day-2" },
  { date: "2030-03-03", id: "day-3" },
];

const options = () => {
  let counter = 0;

  return { newDayTitle: (date: string) => `Day of ${date}`, newSectionId: () => `new-${++counter}` };
};

describe("dateRangeOperations", () => {
  it("builds one change set: window, created days and a complete new order", () => {
    const next = { endDate: "2030-03-04", startDate: "2030-03-02" };
    const operations = dateRangeOperations(planDateRangeChange(sections, next, options()), next);

    expect(operations).toEqual([
      {
        op: "update",
        row: { end_date: "2030-03-04", start_date: "2030-03-02", window_month: null, window_year: null },
        table: "trips",
      },
      { id: "day-2", op: "update", row: { sort_order: 0 }, table: "trip_sections" },
      { id: "day-3", op: "update", row: { sort_order: 1 }, table: "trip_sections" },
      {
        op: "insert",
        row: { date: "2030-03-04", id: "new-1", sort_order: 2, title: "Day of 2030-03-04" },
        table: "trip_sections",
      },
      { id: "ideas", op: "update", row: { sort_order: 3 }, table: "trip_sections" },
      { id: "day-1", op: "update", row: { date: null, sort_order: 4 }, table: "trip_sections" },
    ]);
  });

  it("never deletes anything", () => {
    const next = { endDate: "2031-01-02", startDate: "2031-01-01" };
    const operations = dateRangeOperations(planDateRangeChange(sections, next, options()), next);

    expect(operations.some((operation) => operation.op === "delete")).toBe(false);
  });

  it("clears exact dates for a month window", () => {
    const next = { month: 3, year: 2030 };
    const [window] = dateRangeOperations(planDateRangeChange(sections, next, options()), next);

    expect(window).toMatchObject({ row: { end_date: null, start_date: null, window_month: 3, window_year: 2030 } });
  });
});
