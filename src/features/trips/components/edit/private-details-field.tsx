"use client";

import {
  BanknoteIcon, IdCardIcon, LockIcon, NotebookPenIcon, PlusIcon, TicketIcon
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useText } from "@/hooks/use-text";

import { PRIVATE_CATEGORIES, newPrivateDetail, privateDetailProblem } from "../../domain/edit/private-details";

import {
  MoreDetails, RowControls, TextField, moveInList
} from "./fields";

import type { PrivateCategory, PrivateDetailValues } from "../../domain/edit/private-details";
import type { LucideIcon } from "lucide-react";

/** One icon per kind of private detail, in the editor and on the cards. */
export const PRIVATE_CATEGORY_ICON: Record<PrivateCategory, LucideIcon> = {
  booking_reference: TicketIcon,
  personal: IdCardIcon,
  price: BanknoteIcon,
  private_note: NotebookPenIcon,
};

type PrivateDetailsFieldProps = {
  values: PrivateDetailValues[],
  onChange: (values: PrivateDetailValues[]) => void,
  showErrors: boolean,
  /** The currency a new price starts with (e.g. the last one used). */
  defaultCurrency?: string,
  /**
   * The sheet is only about private details (the trip-wide ones): no group
   * heading (the sheet's title says it), and an empty sheet offers each kind
   * as a tile.
   */
  standalone?: boolean
};

/** The list of details, each kind with its own fields. */
function DetailCards({
  onChange, showErrors, values,
}: Pick<PrivateDetailsFieldProps, "values" | "onChange" | "showErrors">) {
  const t = useText("trips.edit.private");
  const setAt = (index: number, patch: Partial<PrivateDetailValues>) => onChange(values.map((detail, at) => (at === index ? { ...detail, ...patch } : detail)));

  return (
    <ul className="flex flex-col gap-3">
      {values.map((detail, index) => {
        const problem = showErrors ? privateDetailProblem(detail) : null;
        const text = (key: keyof Omit<PrivateDetailValues, "id" | "category">) => ({
          onChange: (value: string) => setAt(index, { [key]: value }), value: detail[key],
        });
        const errorFor = (code: NonNullable<typeof problem>) => (problem === code ? t(code) : undefined);
        const Icon = PRIVATE_CATEGORY_ICON[detail.category];

        return (
          <li key={detail.id} className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3">
            <div className="flex items-center gap-2">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-brand-text" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{t(`categories.${detail.category}`)}</span>
              <RowControls
                index={index}
                label={t(`categories.${detail.category}`)}
                length={values.length}
                onMove={(from, to) => onChange(moveInList(values, from, to))}
                onRemove={() => onChange(values.filter((_, at) => at !== index))}
              />
            </div>
            {detail.category === "price" && (
              <>
                <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
                  <TextField error={errorFor("amountInvalid")} inputMode="decimal" label={t("amount")} {...text("amount")} />
                  <TextField error={errorFor("currencyInvalid")} label={t("currency")} maxLength={3} placeholder={t("currencyPlaceholder")} {...text("currency")} />
                </div>
                <TextField hint={t("priceLabelHint")} label={t("label")} {...text("label")} />
                <TextField multiline label={t("note")} rows={2} {...text("note")} />
              </>
            )}
            {detail.category === "booking_reference" && (
              <>
                <TextField required error={errorFor("referenceRequired")} label={t("reference")} {...text("reference")} />
                <TextField hint={t("providerHint")} label={t("provider")} {...text("provider")} />
                <TextField multiline label={t("note")} rows={2} {...text("note")} />
              </>
            )}
            {detail.category === "personal" && (
              <>
                <TextField required error={errorFor("labelRequired")} hint={t("personalLabelHint")} label={t("label")} {...text("label")} />
                <TextField required error={errorFor("valueRequired")} label={t("value")} {...text("value")} />
              </>
            )}
            {detail.category === "private_note" && <TextField multiline required error={errorFor("textRequired")} label={t("text")} {...text("text")} />}
          </li>
        );
      })}
    </ul>
  );
}

/** "Add a private detail" with each kind and its icon. */
function AddMenu({ onAdd }: { onAdd: (category: PrivateCategory) => void }) {
  const t = useText("trips.edit.private");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button className="self-start" color="secondary" size="sm" type="button" variant="outline" />}>
        <PlusIcon aria-hidden="true" />
        {t("add")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {PRIVATE_CATEGORIES.map((category) => {
          const Icon = PRIVATE_CATEGORY_ICON[category];

          return (
            <DropdownMenuItem key={category} onClick={() => onAdd(category)}>
              <Icon aria-hidden="true" className="text-muted-foreground" />
              {t(`categories.${category}`)}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Each kind as a tile with what it's for: how an empty trip-wide sheet starts. */
function AddTiles({ onAdd }: { onAdd: (category: PrivateCategory) => void }) {
  const t = useText("trips.edit.private");

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t("emptyTripWide")}</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {PRIVATE_CATEGORIES.map((category) => {
          const Icon = PRIVATE_CATEGORY_ICON[category];

          return (
            <li key={category}>
              <button
                className={`
                  flex size-full min-h-11 items-start gap-3 rounded-xl border border-border bg-background/60 p-3 text-start transition-colors
                  outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none
                `}
                type="button"
                onClick={() => onAdd(category)}
              >
                <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text">
                  <Icon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium">{t(`categories.${category}`)}</span>
                  <span className="text-xs text-muted-foreground">{t(`examples.${category}`)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * A record's private details as a list: each one's kind decides its fields
 * (booking reference, price, personal detail or private note). Only
 * planners, and anyone given a full-trip link, see them.
 */
export function PrivateDetailsField({
  defaultCurrency = "", onChange, showErrors, standalone = false, values,
}: PrivateDetailsFieldProps) {
  const t = useText("trips.edit.private");
  const add = (category: PrivateCategory) => onChange([...values, newPrivateDetail(category, category === "price" ? defaultCurrency : "")]);

  if (standalone) {
    return values.length === 0
      ? <AddTiles onAdd={add} />
      : (
        <div className="flex flex-col gap-4">
          <DetailCards showErrors={showErrors} values={values} onChange={onChange} />
          <AddMenu onAdd={add} />
        </div>
      );
  }

  // Folded like the sheet's other extras: a lock, the title and how many there are.
  return (
    <MoreDetails
      filled={values.length}
      hasError={showErrors && values.some((detail) => privateDetailProblem(detail) !== null)}
      icon={<LockIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
      label={t("title")}
      summary={t("added", { count: values.length })}
    >
      <p className="-mt-1 flex items-start gap-2 text-sm text-muted-foreground">
        <LockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {t("hint")}
      </p>
      {values.length > 0 && <DetailCards showErrors={showErrors} values={values} onChange={onChange} />}
      <AddMenu onAdd={add} />
    </MoreDetails>
  );
}
