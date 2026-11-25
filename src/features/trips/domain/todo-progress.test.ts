import { describe, expect, it } from "vitest";

import { dueSoon, isOverdue, progressOf } from "./todo-progress";

const today = "2030-03-10";

describe("todo progress", () => {
  it("counts done tasks of all tasks", () => {
    expect(progressOf([{ status: "done" }, { status: "open" }, {}])).toEqual({ done: 1, total: 3 });
    expect(progressOf([])).toEqual({ done: 0, total: 0 });
  });

  it("marks only open tasks whose due date has passed as overdue", () => {
    expect(isOverdue({ dueDate: "2030-03-09", status: "open" }, today)).toBe(true);
    expect(isOverdue({ dueDate: "2030-03-10", status: "open" }, today)).toBe(false);
    expect(isOverdue({ dueDate: "2030-03-01", status: "done" }, today)).toBe(false);
    expect(isOverdue({ status: "open" }, today)).toBe(false);
  });

  it("lists open tasks overdue or due within seven days, soonest first", () => {
    const todos = [
      { dueDate: "2030-03-17", id: "edge", status: "open" as const },
      { dueDate: "2030-03-18", id: "later", status: "open" as const },
      { dueDate: "2030-03-12", id: "soon", status: "open" as const },
      { dueDate: "2030-02-01", id: "overdue", status: "open" as const },
      { dueDate: "2030-03-11", id: "done", status: "done" as const },
      { id: "undated", status: "open" as const },
    ];

    expect(dueSoon(todos, today).map((todo) => todo.id)).toEqual(["overdue", "soon", "edge"]);
    expect(dueSoon(todos, today, 1).map((todo) => todo.id)).toEqual(["overdue"]);
  });

  it("marks nothing overdue or due while today is unknown (an undated trip before the browser's clock)", () => {
    expect(isOverdue({ dueDate: "2000-01-01", status: "open" }, null)).toBe(false);
    expect(dueSoon([{ dueDate: "2000-01-01", status: "open" }], null)).toEqual([]);
  });
});
