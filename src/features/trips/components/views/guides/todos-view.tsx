"use client";

import { CalendarClockIcon, ListChecksIcon } from "lucide-react";
import { useId, useState } from "react";

import { Switch } from "@/components/ui/switch";
import { useStoredFlag } from "@/hooks/use-stored-flag";
import { useText } from "@/hooks/use-text";
import { localStorageKeys } from "@/lib/storage";
import { cn } from "@/utils/styles";

import { renumberChanges } from "../../../domain/edit/record-changes";
import { dueSoon, progressOf } from "../../../domain/todo-progress";
import { MoveButtons, moveInList } from "../../edit/fields";
import { CategorySheet, TodoSheet } from "../../edit/planning-sheets";
import { useSaveTripChanges } from "../../edit/use-save-trip-changes";
import { useCanEdit, useTripContext } from "../../shell/trip-context";
import { AddRowButton } from "../day/day-extras";
import { Chip } from "../day/day-parts";
import { TodoList } from "../todo-list";
import { useTripToday } from "../use-trip-today";

import {
  GuideAddButton, GuideEditButton, GuideEmpty, GuidePage
} from "./guide-page";

type Editing = { kind: "todo", id: string | null, categoryId?: string } | { kind: "category", id: string | null };

/**
 * Every task of the trip: how many are done (with "Hide done", remembered on
 * this device), the open ones overdue or due within a week, then every task
 * by category in the planner's order (urgent ones marked), then uncategorised tasks. Each task links to its day when it has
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
  const progressId = useId();
  const { todoCategories, todos } = model.trip;
  const [hideDone, setHideDone] = useStoredFlag(localStorageKeys.todosHideDone);
  const today = useTripToday();
  const progress = progressOf(todos);
  const soon = dueSoon(todos, today);
  const shown = (list: typeof todos) => (hideDone ? list.filter((todo) => todo.status !== "done") : list);
  const known = new Set(todoCategories.map((category) => category.id));
  const categoryIds = todoCategories.map((category) => category.id);
  const groups = [
    ...todoCategories.map((category, index) => ({
      all: todos.filter((todo) => todo.categoryId === category.id),
      index,
      key: category.id,
      subtitle: category.subtitle,
      title: category.title,
      urgent: category.urgent,
    })),
    {
      all: todos.filter((todo) => !todo.categoryId || !known.has(todo.categoryId)),
      index: -1,
      key: "other",
      subtitle: undefined,
      title: t("other"),
      urgent: false,
    },
  ]
    .map((group) => ({ ...group, todos: shown(group.all) }))
    // Planners also see empty (or all-done, when hidden) categories, so they can fill or remove them.
    .filter((group) => group.todos.length > 0 || (canEdit && group.index >= 0));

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
      {progress.total === 0 && groups.length === 0 && <GuideEmpty>{t("empty")}</GuideEmpty>}
      {progress.total > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-card px-4 py-3 shadow-xs sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="text-sm font-medium" id={progressId}>{t("progress", progress)}</p>
            <Switch
              checked={hideDone}
              classNames={{ label: "text-sm font-normal text-muted-foreground", wrapper: "items-center" }}
              color="brand"
              label={t("hideDone")}
              size="sm"
              onCheckedChange={setHideDone}
            />
          </div>
          <div
            aria-labelledby={progressId}
            aria-valuemax={progress.total}
            aria-valuemin={0}
            aria-valuenow={progress.done}
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
          >
            <div className="h-full rounded-full bg-brand transition-[width] motion-reduce:transition-none" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        </div>
      )}
      {soon.length > 0 && (
        <section aria-label={t("dueSoon")} className="rounded-2xl border border-callout-alert-border bg-callout-alert px-4 pt-4 pb-2 shadow-xs sm:px-5">
          <div className="mb-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <CalendarClockIcon aria-hidden="true" className="size-4 shrink-0 text-destructive" />
            <h2 className="font-semibold">{t("dueSoon")}</h2>
            <span className="ms-auto text-sm text-muted-foreground">{t("left", { count: soon.length })}</span>
          </div>
          <p className="mb-1 text-sm text-muted-foreground">{t("dueSoonHint")}</p>
          <TodoList showDay todos={soon} />
        </section>
      )}
      {groups.map((group) => {
        const open = group.all.filter((todo) => todo.status !== "done").length;
        const isCategory = group.index >= 0;

        return (
          <section key={group.key} aria-label={group.title} className="rounded-2xl border border-border bg-card px-4 pt-4 pb-2 shadow-xs sm:px-5">
            {/* Title, urgency and count wrap together; a planner's buttons stay at the top right on phones. */}
            <div className="mb-1 flex items-start gap-2">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h2 className="font-semibold wrap-anywhere">{group.title}</h2>
                {group.urgent && <Chip className="bg-pace-busy text-pace-busy-foreground">{t("urgent")}</Chip>}
                <span className={cn("text-sm text-muted-foreground", !(canEdit && isCategory) && "ms-auto")}>{t("left", { count: open })}</span>
              </div>
              {canEdit && isCategory && (
                <span className="-my-1.5 -me-2 flex shrink-0">
                  <MoveButtons
                    disabled={saver.isSaving}
                    downLabel={tCategory("moveDown", { name: group.title })}
                    index={group.index}
                    length={categoryIds.length}
                    upLabel={tCategory("moveUp", { name: group.title })}
                    onMove={move}
                  />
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
