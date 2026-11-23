import { describe, expect, it } from "vitest";

import { RICH_TRIP_IDS as ids, richTripDocument } from "../fixtures/rich-trip";
import { tripDocumentSchema } from "../schema/trip-document";

import { withTodoStatus } from "./mutations";

import type { TripReadModel } from "../types";

const trip = tripDocumentSchema.parse(richTripDocument);
const model: TripReadModel = {
  audience: "member", revision: 1, today: { state: "undated" }, trip, versions: {}
};

describe("withTodoStatus", () => {
  it("marks the task done on the cached trip, so every surface shows it", () => {
    const next = withTodoStatus(model, ids.dayTodo, { completedAt: "2030-03-01T08:00:00.000Z", status: "done" });

    expect(next.trip.todos.find((todo) => todo.id === ids.dayTodo)).toMatchObject({
      completedAt: "2030-03-01T08:00:00.000Z",
      status: "done",
    });
    expect(next.trip.todos.filter((todo) => todo.status === "done")).toHaveLength(2);
    expect(model.trip.todos.find((todo) => todo.id === ids.dayTodo)?.status).toBe("open");
  });

  it("reopens a task and clears its completion time", () => {
    const next = withTodoStatus(model, ids.doneTodo, { completedAt: null, status: "open" });

    expect(next.trip.todos.find((todo) => todo.id === ids.doneTodo)).toMatchObject({ completedAt: undefined, status: "open" });
  });

  it("records the server's version so the next edit of the task is not stale", () => {
    const next = withTodoStatus(model, ids.dayTodo, { completedAt: null, status: "open", version: 4 });

    expect(next).toMatchObject({ versions: { [ids.dayTodo]: 4 } });
  });
});
