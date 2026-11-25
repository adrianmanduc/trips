"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import {
  CalendarDaysIcon, CheckIcon, CircleCheckIcon, CircleIcon
} from "lucide-react";
import { useId } from "react";

import { Link } from "@/components/ui/link";
import { toastManager } from "@/components/ui/toast";
import { useCalendarDates } from "@/hooks/use-calendar-dates";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { useSetTodoStatus } from "../../api/mutations";
import { isOverdue } from "../../domain/todo-progress";
import { canTickTodos, useTripContext } from "../shell/trip-context";
import { useTripPage } from "../shell/use-trip-page";

import { GuideEditButton } from "./guides/guide-page";
import { useDayLabel } from "./use-day-label";
import { useTripToday } from "./use-trip-today";

import type { TripView } from "../../domain/trip-days";
import type { TodoStatus } from "../../schema/trip-document";

type Todo = TripView["todos"][number];

function TodoText({ todo }: { todo: Todo }) {
  const t = useText("trips.trip.day.todo");
  const dates = useCalendarDates();
  const today = useTripToday();
  const done = todo.status === "done";
  const overdue = isOverdue(todo, today);

  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className={cn("wrap-anywhere", done && "text-muted-foreground line-through decoration-muted-foreground/60")}>{todo.title}</span>
      {todo.details && <span className="text-sm wrap-anywhere text-muted-foreground">{todo.details}</span>}
      {todo.dueDate && !done && (
        <span className={cn("text-sm", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
          {t(overdue ? "overdue" : "due", { date: dates.date(todo.dueDate) })}
        </span>
      )}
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
 * day view and Trip To-dos agree at once in either layout. With `showDay`
 * (Trip To-dos), a task that belongs to a day links to that day's to-dos;
 * the link sits beside the row, not inside its tap target. With `onEdit`
 * (Plan editors) each task gets an edit button beside its tap target.
 */
export function TodoList({ onEdit, showDay = false, todos }: { todos: Todo[], showDay?: boolean, onEdit?: (todoId: string) => void }) {
  const t = useText("trips.trip.day.todo");
  const tEdit = useText("trips.edit.todo");
  const { days, layout, model, tripId } = useTripContext();
  const { href } = useTripPage(tripId, layout);
  const labelOf = useDayLabel();
  const tickable = canTickTodos(model);

  return (
    <ul className="flex flex-col">
      {todos.map((todo) => {
        const day = showDay && todo.sectionId ? days.find((candidate) => candidate.sectionId === todo.sectionId) : undefined;

        return (
          <li key={todo.id}>
            <div className="flex items-start gap-1">
              <div className="min-w-0 flex-1">{tickable ? <TickableTodo todo={todo} /> : <ReadOnlyTodo todo={todo} />}</div>
              {onEdit && <GuideEditButton className="-me-2 mt-0.5" label={tEdit("edit", { title: todo.title })} onClick={() => onEdit(todo.id)} />}
            </div>
            {day && (
              <Link
                className={`
                  ms-8 -mt-1 mb-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-brand-text underline-offset-4
                  outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0
                `}
                href={`${href(`days/${day.sectionId}`)}#todos`}
              >
                <CalendarDaysIcon aria-hidden="true" className="size-3.5 shrink-0" />
                {day.dayNumber === null
                  ? labelOf(day).title
                  : t("onDay", { number: day.dayNumber, title: labelOf(day).title })}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
