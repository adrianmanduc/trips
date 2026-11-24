"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, CircleCheckIcon, CircleIcon } from "lucide-react";
import { useId } from "react";

import { toastManager } from "@/components/ui/toast";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { useSetTodoStatus } from "../../api/mutations";
import { canTickTodos, useTripContext } from "../shell/trip-context";

import type { TripView } from "../../domain/trip-days";
import type { TodoStatus } from "../../schema/trip-document";

type Todo = TripView["todos"][number];

function TodoText({ todo }: { todo: Todo }) {
  const t = useText("trips.trip.day.todo");
  const dates = useCalendarDates();
  const done = todo.status === "done";

  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className={cn("wrap-anywhere", done && "text-muted-foreground line-through decoration-muted-foreground/60")}>{todo.title}</span>
      {todo.details && <span className="text-sm wrap-anywhere text-muted-foreground">{todo.details}</span>}
      {todo.dueDate && !done && <span className="text-sm text-muted-foreground">{t("due", { date: dates.date(todo.dueDate) })}</span>}
    </span>
  );
}

/** A tickable task: the whole row is the tap target. */
function TickableTodo({ todo }: { todo: Todo }) {
  const t = useText("trips.trip.day.todo");
  const { tripId } = useTripContext();
  const setStatus = useSetTodoStatus();
  const id = useId();

  const change = (status: TodoStatus) => {
    setStatus.mutate({ status, todoId: todo.id, tripId }, {
      onError: () => {
        toastManager.add({
          actionProps: { children: t("retry"), onClick: () => change(status) },
          title: t("tickFailed"),
          type: "error",
        });
      },
    });
  };

  return (
    <label
      className={`
        -mx-2 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60
        has-focus-visible:ring-2 has-focus-visible:ring-ring motion-reduce:transition-none
      `}
      htmlFor={id}
    >
      <CheckboxPrimitive.Root
        checked={todo.status === "done"}
        className={`
          mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-input bg-card outline-none
          data-checked:border-brand data-checked:bg-brand data-checked:text-brand-foreground
        `}
        id={id}
        onCheckedChange={(checked) => change(checked ? "done" : "open")}
      >
        <CheckboxPrimitive.Indicator>
          <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <TodoText todo={todo} />
    </label>
  );
}

/** A task the viewer may read but not tick: a status mark instead of a checkbox. */
function ReadOnlyTodo({ todo }: { todo: Todo }) {
  const t = useText("trips.trip.day.todo");
  const done = todo.status === "done";
  const Icon = done ? CircleCheckIcon : CircleIcon;

  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", done ? "text-brand" : "text-muted-foreground")} />
      <span className="sr-only">
        {done ? t("done") : t("open")}
        :
        {" "}
      </span>
      <TodoText todo={todo} />
    </div>
  );
}

/**
 * Tasks with a tick box for viewers who may set their status (members in
 * v1), else with a read-only mark. A tick updates the cached trip, so the
 * day view and Trip To-dos agree at once in either layout.
 */
export function TodoList({ todos }: { todos: Todo[] }) {
  const { model } = useTripContext();
  const tickable = canTickTodos(model);

  return (
    <ul className="flex flex-col">
      {todos.map((todo) => (
        <li key={todo.id}>
          {tickable ? <TickableTodo todo={todo} /> : <ReadOnlyTodo todo={todo} />}
        </li>
      ))}
    </ul>
  );
}
