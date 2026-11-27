"use client";

import {
  CheckIcon, CircleDashedIcon, CoinsIcon, PlusIcon, WalletIcon
} from "lucide-react";
import { useFormatter } from "next-intl";
import {
  Fragment, useEffect, useMemo, useRef, useState
} from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import {
  EXPENSE_CATEGORIES, NO_BUDGET_FILTER, expenseCategoryOf, filterEntries, getBudget, sortEntries, sumEntries
} from "../../../domain/budget";
import { expenseChanges, expenseValuesOf } from "../../../domain/edit/budget-changes";
import { BudgetRatesSheet, ExpenseSheet } from "../../edit/budget-sheets";
import { useRecordVersion, useSaveTripChanges } from "../../edit/use-save-trip-changes";
import { useCanEdit, useTripContext } from "../../shell/trip-context";

import { EXPENSE_CATEGORY_ICONS } from "./budget-icons";
import { GuideAddButton, GuideEmpty, GuidePage } from "./guide-page";

import type { BudgetEntry, BudgetFilter, BudgetSort } from "../../../domain/budget";
import type { ExpenseCategory, TripSensitive } from "../../../schema/trip-document";

type Editing = { kind: "expense", expenseId: string | null } | { kind: "rates" };
type PriceDetail = Extract<TripSensitive, { category: "price" }>;

/*
 * One ledger for every width. From `sm` each row is a line of a sheet with
 * four aligned columns; on a phone the same cells fold into two lines (what
 * and its home-currency amount, then status and the original amount). One
 * list, one set of filters, nothing to switch between.
 */
const ROW = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 sm:grid-cols-[minmax(0,1fr)_8.5rem_8.5rem_8.5rem] sm:items-center sm:gap-x-4 sm:px-5";
const CELL_STATUS = "col-start-1 row-start-2 mt-1 sm:col-start-2 sm:row-start-1 sm:mt-0";
const CELL_ORIGINAL = "col-start-2 row-start-2 mt-1 text-end text-sm text-muted-foreground tabular-nums sm:col-start-3 sm:row-start-1 sm:mt-0 sm:text-base sm:text-foreground";
const CELL_HOME = "col-start-2 row-start-1 text-end font-medium tabular-nums sm:col-start-4";

const CHIP = `
  touch-target relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-sm font-medium
  whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
  motion-reduce:transition-none
`;
const CHIP_ON = "border-transparent bg-brand-subtle text-foreground";

const STATUSES = ["all", "paid", "toPay"] as const satisfies readonly BudgetFilter["status"][];

/**
 * Whether `target` has scrolled up under the sticky bars (the app header, or
 * nothing where the header scrolls away). `bar` is the sticky element whose
 * `top` says where that line is. False where IntersectionObserver is missing.
 */
function useScrolledPast(target: React.RefObject<HTMLElement | null>, bar: React.RefObject<HTMLElement | null>): boolean {
  const [past, setPast] = useState(false);

  useEffect(() => {
    const element = target.current;

    if (!element || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const top = bar.current ? Number.parseFloat(getComputedStyle(bar.current).top) : Number.NaN;
    const line = Number.isFinite(top) ? top : 64;
    const observer = new IntersectionObserver(([entry]) => {
      // Gone above the line, not below the fold.
      setPast(!entry.isIntersecting && entry.boundingClientRect.top < line);
    }, { rootMargin: `-${line}px 0px 0px 0px` });

    observer.observe(element);

    return () => observer.disconnect();
  }, [bar, target]);

  return past;
}
const SORTS = ["category", "amount", "name"] as const satisfies readonly BudgetSort[];

/**
 * The trip's budget: every recorded cost in one ledger, with a total in the
 * home currency. Narrow it by words, category or paid status; the last line
 * always sums what is shown. Costs are private details, so the page exists
 * only in the complete trip (members and Full trip links); a planner in Plan
 * adds and edits expenses, ticks them paid, and sets the currency and rates.
 */
export function BudgetView() {
  const t = useText("trips.trip.guides.budget");
  const tEdit = useText("trips.edit.expense");
  const format = useFormatter();
  const { model } = useTripContext();
  const canEdit = useCanEdit();
  const { isSaving, save } = useSaveTripChanges();
  const versionOf = useRecordVersion();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [filter, setFilter] = useState<BudgetFilter>(NO_BUDGET_FILTER);
  const [sort, setSort] = useState<BudgetSort>("category");
  const summaryRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // Once the summary has scrolled away, a slim bar keeps the total and "Add expense" in reach.
  const scrolledPast = useScrolledPast(summaryRef, barRef);
  const sensitive: TripSensitive[] = "sensitive" in model.trip ? model.trip.sensitive : [];
  const budget = useMemo(() => ("sensitive" in model.trip ? getBudget(model.trip) : null), [model.trip]);
  const base = budget?.baseCurrency ?? null;
  const money = (amount: number, currency: string) => format.number(amount, { currency, style: "currency" });

  const all = useMemo(() => budget?.groups.flatMap((group) => group.entries) ?? [], [budget]);
  const shown = useMemo(() => sortEntries(filterEntries(all, filter), sort), [all, filter, sort]);
  const isFiltered = filter.query.trim() !== "" || filter.category !== null || filter.status !== "all";
  // Under their categories unless another order was asked for: then the category is said on each row.
  const sections: { category: ExpenseCategory | null, entries: BudgetEntry[] }[] = sort === "category"
    ? EXPENSE_CATEGORIES.map((category) => ({ category, entries: shown.filter((entry) => entry.category === category) })).filter((group) => group.entries.length > 0)
    : [{ category: null, entries: shown }];

  const togglePaid = (entry: BudgetEntry) => {
    const detail = sensitive.find((candidate): candidate is PriceDetail => candidate.id === entry.id && candidate.category === "price");

    if (!detail) {
      return;
    }

    void save(expenseChanges({
      detail,
      id: detail.id,
      sortOrder: sensitive.filter((other) => !other.target === !detail.target).indexOf(detail),
      values: { ...expenseValuesOf(detail, { category: expenseCategoryOf(detail), currency: detail.fields.currency }), paid: !entry.paid },
      version: versionOf(detail.id),
    }), { toastOnError: "save" });
  };

  const status = (entry: BudgetEntry) => {
    const Icon = entry.paid ? CheckIcon : CircleDashedIcon;
    const label = (
      <>
        <Icon aria-hidden="true" className={cn("size-3.5", entry.paid && "text-brand-text")} />
        {t(entry.paid ? "statusPaid" : "statusToPay")}
      </>
    );

    return canEdit
      ? (
        <button
          aria-label={t(entry.paid ? "markUnpaid" : "markPaid", { name: entry.title || t("untitled") })}
          aria-pressed={entry.paid}
          className={`
            touch-target relative -mx-2 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-sm text-muted-foreground outline-none
            hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60
          `}
          disabled={isSaving}
          type="button"
          onClick={() => togglePaid(entry)}
        >
          {label}
        </button>
      )
      : <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">{label}</span>;
  };

  const categoryIcon = (category: ExpenseCategory, className = "size-4") => {
    const Icon = EXPENSE_CATEGORY_ICONS[category];

    return <Icon aria-hidden="true" className={cn("shrink-0", className)} />;
  };

  const what = (entry: BudgetEntry) => (
    <>
      <span className="font-medium wrap-anywhere">{entry.title || t("untitled")}</span>
      {sort !== "category" && (
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          {categoryIcon(entry.category, "size-3.5")}
          {t(`categories.${entry.category}`)}
        </span>
      )}
      {/* One quiet line, so rows stay a line of a sheet: the rest is in the expense itself. */}
      {(entry.detail || entry.note) && (
        <span className="truncate text-sm text-muted-foreground" title={[entry.detail, entry.note].filter(Boolean).join(". ")}>
          {entry.detail}
          {entry.detail && entry.note && <span aria-hidden="true" className="mx-1.5 text-border">/</span>}
          {entry.note}
        </span>
      )}
    </>
  );

  return (
    <GuidePage
      actions={canEdit && (
        <>
          {budget && budget.count > 0 && (
            <Button color="secondary" size="sm" variant="outline" onClick={() => setEditing({ kind: "rates" })}>
              <CoinsIcon aria-hidden="true" />
              {t("rates")}
            </Button>
          )}
          <GuideAddButton onClick={() => setEditing({ expenseId: null, kind: "expense" })}>{tEdit("add")}</GuideAddButton>
        </>
      )}
      description={t("description")}
      icon={WalletIcon}
      title={t("title")}
    >
      {editing?.kind === "expense" && <ExpenseSheet expenseId={editing.expenseId} onClose={() => setEditing(null)} />}
      {editing?.kind === "rates" && <BudgetRatesSheet onClose={() => setEditing(null)} />}
      {!budget || budget.count === 0
        ? <GuideEmpty>{t("empty")}</GuideEmpty>
        : (
          <>
            <section ref={summaryRef} aria-label={t("summary")} className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:px-5">
              {base
                ? (
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:items-end sm:gap-x-10">
                    <div className="col-span-2 flex flex-col">
                      <dt className="text-sm text-muted-foreground">{t("total")}</dt>
                      <dd className="text-3xl font-semibold tracking-tight tabular-nums">{money(budget.total, base)}</dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-sm text-muted-foreground">{t("paid")}</dt>
                      <dd className="text-lg font-medium tabular-nums">{money(budget.paid, base)}</dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-sm text-muted-foreground">{t("toPay")}</dt>
                      <dd className="text-lg font-medium tabular-nums">{money(budget.toPay, base)}</dd>
                    </div>
                  </dl>
                )
                : <p className="font-medium">{t("chooseBase")}</p>}
              {base && budget.missingRates.length > 0 && (
                <p className="mt-3 text-sm text-muted-foreground">{t("missingRates", { currencies: format.list(budget.missingRates, { type: "conjunction" }) })}</p>
              )}
              {base && budget.foreignCurrencies.some((currency) => budget.rates[currency]) && (
                <p className="mt-3 text-sm text-muted-foreground">
                  {t("ratesUsed", {
                    rates: format.list(
                      budget.foreignCurrencies.filter((currency) => budget.rates[currency]).map((currency) => t("rate", { base, currency, rate: budget.rates[currency] })),
                      { type: "conjunction" },
                    ),
                  })}
                </p>
              )}
            </section>

            {/*
              Takes no room: the bar inside hangs from a zero-height sticky line, so it lies over the page only
              once the summary above has gone under the header. Edge to edge on a phone, like the day bar.
            */}
            <div ref={barRef} className="sticky top-(--shell-sticky-top,4rem) z-20 -mx-4 -mb-4 h-0 sm:-mx-5 lg:mx-0">
              <div
                aria-hidden={!scrolledPast}
                aria-label={t("bar")}
                className={cn(
                  `
                    absolute inset-x-0 top-0 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-2 backdrop-blur-md
                    transition-[opacity,translate] duration-200 ease-out supports-backdrop-filter:bg-background/80 motion-reduce:transition-none sm:px-5
                    lg:px-0
                  `,
                  scrolledPast ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0",
                )}
                inert={!scrolledPast}
                role="region"
              >
                {base
                  ? (
                    <dl className="flex min-w-0 flex-1 items-baseline gap-x-4 gap-y-0 leading-tight">
                      <div className="flex min-w-0 flex-col">
                        <dt className="text-xs text-muted-foreground">{t(isFiltered ? "shownLabel" : "total")}</dt>
                        <dd className="text-lg font-semibold tracking-tight tabular-nums">{money(isFiltered ? sumEntries(shown) : budget.total, base)}</dd>
                      </div>
                      <div className="flex min-w-0 flex-col max-[22rem]:hidden">
                        <dt className="text-xs text-muted-foreground">{t(isFiltered ? "total" : "toPay")}</dt>
                        <dd className="text-sm font-medium text-muted-foreground tabular-nums">{money(isFiltered ? budget.total : budget.toPay, base)}</dd>
                      </div>
                    </dl>
                  )
                  : <p className="min-w-0 flex-1 truncate text-sm font-medium">{t("chooseBase")}</p>}
                {canEdit && (
                  <Button className="shrink-0" size="sm" onClick={() => setEditing({ expenseId: null, kind: "expense" })}>
                    <PlusIcon aria-hidden="true" />
                    {tEdit("add")}
                  </Button>
                )}
              </div>
            </div>

            {/* One surface: the filters are the ledger's own toolbar, so its fields sit on the card, not on the page. */}
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
              <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:px-5" role="search">
                {/*
                  A phone has search and order side by side, then the paid filter on its own line, so nothing is cut
                  off; from `sm` the three share one line: search, then the paid filter and the order at the end.
                */}
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:gap-3">
                  <Input
                    aria-label={t("filters.search")}
                    className="sm:max-w-xs"
                    placeholder={t("filters.search")}
                    type="search"
                    value={filter.query}
                    onChange={(event) => setFilter({ ...filter, query: event.target.value })}
                  />
                  <Select
                    items={SORTS.map((value) => ({ label: t(`sort.${value}`), value }))}
                    value={sort}
                    onValueChange={(next) => setSort((next ?? "category") as BudgetSort)}
                  >
                    <SelectTrigger aria-label={t("sort.label")} className="w-auto min-w-0 sm:order-2 sm:min-w-44"><SelectValue /></SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      {SORTS.map((value) => <SelectItem key={value} value={value}>{t(`sort.${value}`)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <div aria-label={t("filters.status")} className="col-span-2 flex gap-1.5 sm:order-1 sm:ms-auto" role="group">
                    {STATUSES.map((value) => (
                      <button
                        key={value}
                        aria-pressed={filter.status === value}
                        className={cn(CHIP, filter.status === value && CHIP_ON)}
                        type="button"
                        onClick={() => setFilter({ ...filter, status: value })}
                      >
                        {t(`filters.statuses.${value}`)}
                      </button>
                    ))}
                  </div>
                </div>
                <div aria-label={t("filters.category")} className="-mx-1 flex scrollbar-subtle gap-1.5 overflow-x-auto p-1" role="group">
                  <button
                    aria-pressed={filter.category === null}
                    className={cn(CHIP, filter.category === null && CHIP_ON)}
                    type="button"
                    onClick={() => setFilter({ ...filter, category: null })}
                  >
                    {t("filters.allCategories")}
                  </button>
                  {budget.groups.map((group) => (
                    <button
                      key={group.category}
                      aria-pressed={filter.category === group.category}
                      className={cn(CHIP, filter.category === group.category && CHIP_ON)}
                      type="button"
                      onClick={() => setFilter({ ...filter, category: filter.category === group.category ? null : group.category })}
                    >
                      {categoryIcon(group.category, "size-3.5 text-muted-foreground")}
                      {t(`categories.${group.category}`)}
                      <span className="text-muted-foreground tabular-nums">{group.entries.length}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div aria-label={t("ledger")} role="table">
                {/* The column headings exist for the sheet layout only: a phone's two-line rows label themselves. */}
                <div className={cn(ROW, "hidden border-b border-border bg-muted/40 py-2 text-sm font-medium text-muted-foreground sm:grid")} role="row">
                  <span role="columnheader">{t("columns.what")}</span>
                  <span role="columnheader">{t("columns.status")}</span>
                  <span className="text-end" role="columnheader">{t("columns.amount")}</span>
                  <span className="text-end" role="columnheader">{base ? t("columns.converted", { currency: base }) : t("columns.total")}</span>
                </div>

                {shown.length === 0 && (
                  <div className="flex flex-col items-start gap-2 px-4 py-6 sm:px-5">
                    <p className="text-muted-foreground">{t("noMatches")}</p>
                    <Button color="secondary" size="sm" variant="outline" onClick={() => setFilter(NO_BUDGET_FILTER)}>{t("clear")}</Button>
                  </div>
                )}

                {sections.map((section) => (
                  <Fragment key={section.category ?? "all"}>
                    {section.category && (
                      <div className={cn(ROW, "border-b border-border/70 bg-muted/25 py-2 not-first:border-t")} role="row">
                        <div className="flex items-center gap-2 sm:col-span-3" role="cell">
                          <span aria-hidden="true" className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text">
                            {categoryIcon(section.category)}
                          </span>
                          <h2 className="font-semibold">{t(`categories.${section.category}`)}</h2>
                          <span className="text-sm text-muted-foreground tabular-nums">{section.entries.length}</span>
                        </div>
                        {base && <span className="self-center text-end font-semibold tabular-nums" role="cell">{money(sumEntries(section.entries), base)}</span>}
                      </div>
                    )}
                    {section.entries.map((entry) => (
                      <div key={entry.id} className={cn(ROW, "border-b border-border/60 py-2.5 last:border-b-0")} role="row">
                        <div className="col-start-1 row-start-1 min-w-0" role="cell">
                          {canEdit
                            ? (
                              <button
                                aria-label={tEdit("edit", { name: entry.title || t("untitled") })}
                                className={`
                                -mx-2 flex w-[calc(100%+1rem)] flex-col gap-0.5 rounded-md px-2 py-0.5 text-start outline-none hover:bg-muted
                                focus-visible:ring-2 focus-visible:ring-ring
                              `}
                                type="button"
                                onClick={() => setEditing({ expenseId: entry.id, kind: "expense" })}
                              >
                                {what(entry)}
                              </button>
                            )
                            : <div className="flex flex-col gap-0.5">{what(entry)}</div>}
                        </div>
                        <div className={CELL_STATUS} role="cell">{status(entry)}</div>
                        <div className={CELL_ORIGINAL} role="cell">
                          <span className={cn(entry.currency === base && "sm:text-muted-foreground")}>{money(entry.amount, entry.currency)}</span>
                        </div>
                        <div className={CELL_HOME} role="cell">
                          {entry.converted !== null && base
                            ? money(entry.converted, base)
                            : <span className="text-sm font-normal text-muted-foreground">{base ? t("noRate") : money(entry.amount, entry.currency)}</span>}
                        </div>
                      </div>
                    ))}
                  </Fragment>
                ))}

                {shown.length > 0 && base && (
                  <div className={cn(ROW, "border-t border-border bg-muted/40 py-3")} role="row">
                    <span className="font-semibold sm:col-span-3" role="cell">
                      {isFiltered ? t("shownTotal", { shown: shown.length, total: all.length }) : t("allTotal", { total: all.length })}
                    </span>
                    <span className="text-end text-lg font-semibold tabular-nums" role="cell">{money(sumEntries(shown), base)}</span>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
    </GuidePage>
  );
}
