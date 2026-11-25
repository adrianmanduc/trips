import { addDays } from "@/utils/calendar-dates";

type ProgressTodo = { status?: "open" | "done" };
type DueTodo = ProgressTodo & { dueDate?: string };

/** How many tasks are done, of how many. */
export function progressOf(todos: readonly ProgressTodo[]) {
  return { done: todos.filter((todo) => todo.status === "done").length, total: todos.length };
}

/**
 * An open task whose due date has passed (dates are local `YYYY-MM-DD`, so
 * they compare as text). With `today` unknown, nothing is overdue.
 */
export function isOverdue(todo: DueTodo, today: string | null): boolean {
  return today !== null && todo.status !== "done" && Boolean(todo.dueDate) && (todo.dueDate as string) < today;
}

/**
 * Open tasks that are overdue or due within `days` days of `today`
 * (inclusive), soonest first. A task without a due date is never listed, and
 * nothing is listed while `today` is unknown.
 */
export function dueSoon<T extends DueTodo>(todos: readonly T[], today: string | null, days = 7): T[] {
  if (today === null) {
    return [];
  }

  const until = addDays(today, days);

  return todos
    .filter((todo) => todo.status !== "done" && todo.dueDate !== undefined && todo.dueDate <= until)
    .toSorted((first, second) => (first.dueDate as string).localeCompare(second.dueDate as string));
}
