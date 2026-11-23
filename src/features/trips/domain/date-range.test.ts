import { describe, expect, it } from "vitest";

import { planDateRangeChange } from "./date-range";

const sections = [
  { date: null, id: "ideas" },
  { date: "2030-03-01", id: "day-1" },
  { date: "2030-03-02", id: "day-2" },
  { date: "2030-03-03", id: "day-3" },
];

function options() {
  let counter = 0;

  return {
    newDayTitle: (date: string) => `Day of ${date}`,
    newSectionId: () => `new-${++counter}`,
  };
}

describe("planDateRangeChange", () => {
  it("keeps days that still fit, unschedules the rest and creates missing days", () => {
    const plan = planDateRangeChange(sections, { endDate: "2030-03-04", startDate: "2030-03-02" }, options());

    expect(plan.keptDays).toEqual([
      { date: "2030-03-02", sectionId: "day-2" },
      { date: "2030-03-03", sectionId: "day-3" },
    ]);
    expect(plan.unscheduledDays).toEqual([{ previousDate: "2030-03-01", sectionId: "day-1" }]);
    expect(plan.createdDays).toEqual([{ date: "2030-03-04", sectionId: "new-1" }]);
  });

  it("builds one change set: window, dates and a complete new order", () => {
    const plan = planDateRangeChange(sections, { endDate: "2030-03-04", startDate: "2030-03-02" }, options());

    expect(plan.operations[0]).toEqual({
      op: "upsert",
      row: { end_date: "2030-03-04", start_date: "2030-03-02", window_month: null, window_year: null },
      table: "trips",
    });
    expect(plan.operations.slice(1).map((operation) => operation.op === "upsert" && operation.row)).toEqual([
      { id: "day-2", sort_order: 0 },
      { id: "day-3", sort_order: 1 },
      { date: "2030-03-04", id: "new-1", sort_order: 2, title: "Day of 2030-03-04" },
      { id: "ideas", sort_order: 3 },
      { date: null, id: "day-1", sort_order: 4 },
    ]);
  });

  it("never deletes anything", () => {
    const plan = planDateRangeChange(sections, { endDate: "2031-01-02", startDate: "2031-01-01" }, options());

    expect(plan.operations.every((operation) => operation.op === "upsert")).toBe(true);
    expect(plan.unscheduledDays.map((day) => day.sectionId)).toEqual(["day-1", "day-2", "day-3"]);
  });

  it("unschedules every day when the trip goes back to a month window", () => {
    const plan = planDateRangeChange(sections, { month: 3, year: 2030 }, options());

    expect(plan.createdDays).toEqual([]);
    expect(plan.unscheduledDays).toHaveLength(3);
    expect(plan.operations[0]).toMatchObject({
      row: { end_date: null, start_date: null, window_month: 3, window_year: 2030 },
    });
  });
});
