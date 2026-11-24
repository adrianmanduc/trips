"use client";

import { ListChecksIcon } from "lucide-react";

import { useText } from "@/hooks/use-text";

import { useTripContext } from "../../shell/trip-context";
import { Chip } from "../day/day-parts";
import { TodoList } from "../todo-list";

import { GuideEmpty, GuidePage } from "./guide-page";

/**
 * Every task of the trip, by category in the planner's order (urgent ones
 * marked), then uncategorised tasks. Each task links to its day when it has
 * one; ticking here and on the day page is the same record.
 */
export function TodosView() {
  const t = useText("trips.trip.guides.todos");
  const { model } = useTripContext();
  const { todoCategories, todos } = model.trip;
  const known = new Set(todoCategories.map((category) => category.id));
  const groups = [
    ...todoCategories.map((category) => ({
      key: category.id,
      subtitle: category.subtitle,
      title: category.title,
      todos: todos.filter((todo) => todo.categoryId === category.id),
      urgent: category.urgent,
    })),
    {
      key: "other",
      subtitle: undefined,
      title: t("other"),
      todos: todos.filter((todo) => !todo.categoryId || !known.has(todo.categoryId)),
      urgent: false,
    },
  ].filter((group) => group.todos.length > 0);

  return (
    <GuidePage description={t("description")} icon={ListChecksIcon} title={t("title")}>
      {groups.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      {groups.map((group) => {
        const open = group.todos.filter((todo) => todo.status !== "done").length;

        return (
          <section key={group.key} aria-label={group.title} className="rounded-2xl border border-border bg-card px-4 pt-4 pb-2 shadow-xs sm:px-5">
            <div className="mb-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="font-semibold wrap-anywhere">{group.title}</h2>
              {group.urgent && <Chip className="bg-pace-busy text-pace-busy-foreground">{t("urgent")}</Chip>}
              <span className="ms-auto text-sm text-muted-foreground">{t("left", { count: open })}</span>
            </div>
            {group.subtitle && <p className="mb-1 text-sm text-muted-foreground">{group.subtitle}</p>}
            <TodoList showDay todos={group.todos} />
          </section>
        );
      })}
    </GuidePage>
  );
}
