"use client";

import { useState } from "react";

import { useText } from "@/hooks/use-text";

import { EXPENSE_CATEGORIES, expenseCategoryOf, getBudget } from "../../domain/budget";
import {
  budgetSettingsChanges, budgetSettingsProblem, budgetSettingsValuesOf, expenseChanges, expenseProblem, expenseValuesOf
} from "../../domain/edit/budget-changes";
import { useTripContext } from "../shell/trip-context";
import { EXPENSE_CATEGORY_ICONS } from "../views/guides/budget-icons";

import { useDeleteRecord } from "./delete-record-dialog";
import { SelectField, SwitchRow, TextField } from "./fields";
import { RecordSheet } from "./record-sheet";
import { useRecordVersion } from "./use-save-trip-changes";

import type { ExpenseValues } from "../../domain/edit/budget-changes";
import type { TripSensitive } from "../../schema/trip-document";

type PriceDetail = Extract<TripSensitive, { category: "price" }>;

/**
 * Adds an expense to the trip's budget, or edits one. A new one belongs to
 * the trip itself; one attached to a hotel, a booking or a rental stays
 * attached (its record's own sheet edits the same cost).
 */
export function ExpenseSheet({ expenseId, onClose }: { expenseId: string | null, onClose: () => void }) {
  const t = useText("trips.edit.expense");
  const tCategories = useText("trips.trip.guides.budget.categories");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const [newId] = useState(() => crypto.randomUUID());
  const sensitive: TripSensitive[] = "sensitive" in model.trip ? model.trip.sensitive : [];
  const detail = sensitive.find((candidate): candidate is PriceDetail => candidate.id === expenseId && candidate.category === "price") ?? null;
  const budget = "sensitive" in model.trip ? getBudget(model.trip) : null;
  const entry = budget?.groups.flatMap((group) => group.entries).find((candidate) => candidate.id === expenseId);
  // A cost attached to a record is named after it; its own label is then an extra.
  const attachedTo = entry?.target ? entry.title : null;
  const id = detail?.id ?? newId;
  const remove = useDeleteRecord("privateDetail", id, onClose, {
    confirmLabel: t("deleteConfirm"), description: t("deleteDescription"), title: t("deleteTitle"),
  });
  const validate = (values: ExpenseValues) => expenseProblem(values, attachedTo !== null);

  return (
    <>
      <RecordSheet
        draftKey={`${tripId}.expense.${detail ? id : "new"}`}
        initial={expenseValuesOf(detail, {
          category: detail ? expenseCategoryOf(detail) : "other",
          currency: budget?.baseCurrency ?? "",
        })}
        missing={expenseId !== null && !detail}
        title={detail ? t("editTitle") : t("addTitle")}
        toChanges={(values) => expenseChanges({
          detail,
          id,
          // A new one goes after the trip's other own details.
          sortOrder: detail ? sensitive.filter((other) => !other.target === !detail.target).indexOf(detail) : sensitive.filter((other) => !other.target).length,
          values,
          version: versionOf(id),
        })}
        validate={validate}
        onClose={onClose}
        onDelete={detail ? remove.ask : undefined}
      >
        {({ set, showErrors, values }) => {
          const problem = showErrors ? validate(values) : null;

          return (
            <>
              <TextField
                error={problem === "titleRequired" ? t("titleRequired") : undefined}
                hint={attachedTo ? t("attachedHint", { name: attachedTo }) : undefined}
                label={attachedTo ? t("label") : t("title")}
                required={!attachedTo}
                value={values.title}
                onChange={(value) => set("title", value)}
              />
              <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
                <TextField
                  required
                  error={problem === "amountInvalid" ? t("amountInvalid") : undefined}
                  inputMode="decimal"
                  label={t("amount")}
                  value={values.amount}
                  onChange={(value) => set("amount", value)}
                />
                <TextField
                  required
                  error={problem === "currencyInvalid" ? t("currencyInvalid") : undefined}
                  label={t("currency")}
                  maxLength={3}
                  placeholder="EUR"
                  value={values.currency}
                  onChange={(value) => set("currency", value.toUpperCase())}
                />
              </div>
              <SelectField
                label={t("category")}
                options={EXPENSE_CATEGORIES.map((category) => {
                  const Icon = EXPENSE_CATEGORY_ICONS[category];

                  return { label: tCategories(category), leading: <Icon aria-hidden="true" className="size-4 text-muted-foreground" />, value: category };
                })}
                value={values.category}
                onChange={(value) => set("category", value as ExpenseValues["category"])}
              />
              <SwitchRow checked={values.paid} description={t("paidHint")} label={t("paid")} onChange={(checked) => set("paid", checked)} />
              <TextField multiline label={t("note")} rows={2} value={values.note} onChange={(value) => set("note", value)} />
            </>
          );
        }}
      </RecordSheet>
      {remove.dialog}
    </>
  );
}

/**
 * The budget's settings: the currency totals are shown in, and a planning
 * rate for each other currency the trip has costs in. A rate left empty
 * keeps that currency's costs out of the total, which the page says.
 */
export function BudgetRatesSheet({ onClose }: { onClose: () => void }) {
  const t = useText("trips.edit.budgetRates");
  const { model, tripId } = useTripContext();
  const versionOf = useRecordVersion();
  const [newId] = useState(() => crypto.randomUUID());
  const sensitive: TripSensitive[] = "sensitive" in model.trip ? model.trip.sensitive : [];
  const budget = "sensitive" in model.trip ? getBudget(model.trip) : null;
  const settings = budget?.settings ?? null;
  const currencies = [...new Set(sensitive.flatMap((detail) => (detail.category === "price" ? [detail.fields.currency] : [])))];
  const id = settings?.id ?? newId;
  const tripWide = sensitive.filter((other) => !other.target);

  return (
    <RecordSheet
      description={t("description")}
      draftKey={`${tripId}.budgetRates`}
      initial={budgetSettingsValuesOf(settings, budget?.baseCurrency ?? null, currencies)}
      title={t("title")}
      toChanges={(values) => budgetSettingsChanges({
        id,
        settings,
        sortOrder: settings ? tripWide.indexOf(settings) : tripWide.length,
        values,
        version: versionOf(id),
      })}
      validate={budgetSettingsProblem}
      onClose={onClose}
    >
      {({ set, showErrors, values }) => {
        const problem = showErrors ? budgetSettingsProblem(values) : null;
        const base = values.baseCurrency.trim().toUpperCase();

        return (
          <>
            <TextField
              required
              error={problem === "currencyInvalid" ? t("currencyInvalid") : undefined}
              hint={t("baseHint")}
              label={t("base")}
              maxLength={3}
              placeholder="EUR"
              value={values.baseCurrency}
              onChange={(value) => set("baseCurrency", value.toUpperCase())}
            />
            {currencies.filter((currency) => currency !== base).map((currency) => (
              <TextField
                key={currency}
                error={problem === "rateInvalid" && values.rates[currency]?.trim() ? t("rateInvalid") : undefined}
                hint={t("rateHint", { base: base || "…", currency })}
                inputMode="decimal"
                label={t("rate", { currency })}
                value={values.rates[currency] ?? ""}
                onChange={(value) => set("rates", { ...values.rates, [currency]: value })}
              />
            ))}
          </>
        );
      }}
    </RecordSheet>
  );
}
