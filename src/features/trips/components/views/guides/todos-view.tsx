"use client";

import {
  ArrowDownIcon, ArrowUpIcon, ListChecksIcon
} from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";

import { renumberChanges } from "../../../domain/edit/planning-changes";
import { moveInList } from "../../edit/fields";
import { CategorySheet, TodoSheet } from "../../edit/planning-sheets";
import { useSaveTripChanges } from "../../edit/use-save-trip-changes";
import { useCanEdit, useTripContext } from "../../shell/trip-context";
import { AddRowButton } from "../day/day-extras";
import { Chip } from "../day/day-parts";
import { TodoList } from "../todo-list";

import {
  GuideAddButton, GuideEditButton, GuideEmpty, GuidePage
} from "./guide-page";

type Editing = { kind: "todo", id: string | null, categoryId?: string } | { kind: "category", id: string | null };

/**
 * Every task of the trip, by category in the planner's order (urgent ones
 * marked), then uncategorised tasks. Each task links to its day when it has
 * one; ticking here and on the day page is the same record. Plan editors add
 * and edit tasks and categories here, and move categories up and down.
 */
export function TodosView() {
  const t = useText("trips.trip.guides.todos");
  const tTodo = useText("trips.edit.todo");
  const tCategory = useText("trips.edit.category");
  const { model } = useTripContext();
  const canEdit = useCanEdit();
  const saver = useSaveTripChanges();
  const [editing, setEditing] = useState<Editing | null>(null);
  const { todoCategories, todos } = model.trip;
  const known = new Set(todoCategories.map((category) => category.id));
  const categoryIds = todoCategories.map((category) => category.id);
  const groups = [
    ...todoCategories.map((category, index) => ({
      index,
      key: category.id,
      subtitle: category.subtitle,
      title: category.title,
      todos: todos.filter((todo) => todo.categoryId === category.id),
      urgent: category.urgent,
    })),
    {
      index: -1,
      key: "other",
      subtitle: undefined,
      title: t("other"),
      todos: todos.filter((todo) => !todo.categoryId || !known.has(todo.categoryId)),
      urgent: false,
    },
    // Planners also see empty categories, so they can fill or remove them.
  ].filter((group) => group.todos.length > 0 || (canEdit && group.index >= 0));

  const move = (from: number, to: number) => {
    void saver.save(renumberChanges("todoCategory", moveInList(categoryIds, from, to)), { wholeTrip: true });
  };

  return (
    <GuidePage
      actions={canEdit && (
        <>
          <GuideAddButton onClick={() => setEditing({ id: null, kind: "category" })}>{tCategory("add")}</GuideAddButton>
          <GuideAddButton onClick={() => setEditing({ id: null, kind: "todo" })}>{tTodo("add")}</GuideAddButton>
        </>
      )}
      description={t("description")}
      icon={ListChecksIcon}
      title={t("title")}
    >
      {editing?.kind === "todo" && <TodoSheet defaults={{ categoryId: editing.categoryId }} todoId={editing.id} onClose={() => setEditing(null)} />}
      {editing?.kind === "category" && <CategorySheet categoryId={editing.id} onClose={() => setEditing(null)} />}
      {saver.error && <p className="rounded-xl border border-callout-alert-border bg-callout-alert px-3 py-2 text-sm" role="alert">{tCategory("moveFailed")}</p>}
      {groups.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      {groups.map((group) => {
        const open = group.todos.filter((todo) => todo.status !== "done").length;
        const isCategory = group.index >= 0;

        return (
          <section key={group.key} aria-label={group.title} className="rounded-2xl border border-border bg-card px-4 pt-4 pb-2 shadow-xs sm:px-5">
            <div className="mb-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="font-semibold wrap-anywhere">{group.title}</h2>
              {group.urgent && <Chip className="bg-pace-busy text-pace-busy-foreground">{t("urgent")}</Chip>}
              <span className="ms-auto text-sm text-muted-foreground">{t("left", { count: open })}</span>
              {canEdit && isCategory && (
                <span className="-my-2 -me-2 flex">
                  <Button
                    iconOnly
                    aria-label={tCategory("moveUp", { name: group.title })}
                    color="secondary"
                    disabled={group.index === 0 || saver.isSaving}
                    variant="ghost"
                    onClick={() => move(group.index, group.index - 1)}
                  >
                    <ArrowUpIcon aria-hidden="true" />
                  </Button>
                  <Button
                    iconOnly
                    aria-label={tCategory("moveDown", { name: group.title })}
                    color="secondary"
                    disabled={group.index === categoryIds.length - 1 || saver.isSaving}
                    variant="ghost"
                    onClick={() => move(group.index, group.index + 1)}
                  >
                    <ArrowDownIcon aria-hidden="true" />
                  </Button>
                  <GuideEditButton label={tCategory("edit", { name: group.title })} onClick={() => setEditing({ id: group.key, kind: "category" })} />
                </span>
              )}
            </div>
            {group.subtitle && <p className="mb-1 text-sm text-muted-foreground">{group.subtitle}</p>}
            <TodoList showDay todos={group.todos} onEdit={canEdit ? (id) => setEditing({ id, kind: "todo" }) : undefined} />
            {canEdit && (
              <div className="pt-1 pb-2">
                <AddRowButton onClick={() => setEditing({ categoryId: isCategory ? group.key : undefined, id: null, kind: "todo" })}>{tTodo("add")}</AddRowButton>
              </div>
            )}
          </section>
        );
      })}
    </GuidePage>
  );
}
