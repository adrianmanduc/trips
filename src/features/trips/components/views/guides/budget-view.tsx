"use client";

import { CheckIcon, WalletIcon } from "lucide-react";
import { useFormatter } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useText } from "@/hooks/use-text";

import { getBudget } from "../../../domain/budget";
import { BudgetRatesSheet, ExpenseSheet } from "../../edit/budget-sheets";
import { useCanEdit, useTripContext } from "../../shell/trip-context";

import {
  GuideAddButton, GuideEditButton, GuideEmpty, GuidePage
} from "./guide-page";

import type { BudgetEntry } from "../../../domain/budget";

type Editing = { kind: "expense", expenseId: string | null } | { kind: "rates" };

/**
 * The trip's budget: every recorded cost, by category, with one total in the
 * home currency. Costs are private details, so the page exists only in the
 * complete trip (members and Full trip links); a planner in Plan adds and
 * edits expenses and sets the home currency and planning rates.
 */
export function BudgetView() {
  const t = useText("trips.trip.guides.budget");
  const tEdit = useText("trips.edit.expense");
  const format = useFormatter();
  const { model } = useTripContext();
  const canEdit = useCanEdit();
  const [editing, setEditing] = useState<Editing | null>(null);
  const budget = "sensitive" in model.trip ? getBudget(model.trip) : null;
  const money = (amount: number, currency: string) => format.number(amount, { currency, style: "currency" });
  const base = budget?.baseCurrency ?? null;

  const amountOf = (entry: BudgetEntry) => (
    <span className="flex shrink-0 flex-col items-end text-end tabular-nums">
      <span className="font-medium">{entry.converted !== null && base ? money(entry.converted, base) : money(entry.amount, entry.currency)}</span>
      {entry.converted !== null && entry.currency !== base && <span className="text-sm text-muted-foreground">{money(entry.amount, entry.currency)}</span>}
      {entry.converted === null && base && <span className="text-sm text-muted-foreground">{t("noRate")}</span>}
    </span>
  );

  return (
    <GuidePage
      actions={canEdit && (
        <>
          {budget && budget.count > 0 && (
            <Button color="secondary" size="sm" variant="outline" onClick={() => setEditing({ kind: "rates" })}>{t("rates")}</Button>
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
            <section aria-label={t("summary")} className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
              {base
                ? (
                  <dl className="flex flex-wrap items-end gap-x-8 gap-y-3">
                    <div className="flex flex-col">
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
              {base && budget.foreignCurrencies.length > 0 && (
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

            {budget.groups.map((group) => (
              <section key={group.category} aria-labelledby={`budget-${group.category}`} className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
                <header className="flex items-baseline justify-between gap-3 border-b border-border/70 px-4 py-3 sm:px-5">
                  <h2 className="text-lg font-semibold" id={`budget-${group.category}`}>{t(`categories.${group.category}`)}</h2>
                  {base && <span className="font-medium tabular-nums">{money(group.subtotal, base)}</span>}
                </header>
                <ul className="divide-y divide-border/70">
                  {group.entries.map((entry) => (
                    <li key={entry.id} className="flex items-center gap-2 ps-4 pe-2 sm:ps-5">
                      <div className="flex min-w-0 flex-1 items-start gap-3 py-3">
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="font-medium wrap-anywhere">{entry.title || t("untitled")}</span>
                          {entry.detail && <span className="text-sm wrap-anywhere text-muted-foreground">{entry.detail}</span>}
                          {entry.note && <span className="text-sm wrap-anywhere text-muted-foreground">{entry.note}</span>}
                          <span className="mt-0.5 inline-flex items-center gap-1 text-sm text-muted-foreground">
                            {entry.paid && <CheckIcon aria-hidden="true" className="size-3.5 text-brand-text" />}
                            {t(entry.paid ? "statusPaid" : "statusToPay")}
                          </span>
                        </span>
                        {amountOf(entry)}
                      </div>
                      {canEdit
                        ? (
                          <GuideEditButton
                            className="shrink-0"
                            label={tEdit("edit", { name: entry.title || t("untitled") })}
                            onClick={() => setEditing({ expenseId: entry.id, kind: "expense" })}
                          />
                        )
                        : <span aria-hidden="true" className="w-2" />}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
    </GuidePage>
  );
}
