"use client";

import { LockIcon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useText } from "@/hooks/use-text";

import { PRIVATE_CATEGORIES, newPrivateDetail, privateDetailProblem } from "../../domain/edit/private-details";

import { FieldGroup, RowControls, TextField, moveInList } from "./fields";

import type { PrivateCategory, PrivateDetailValues } from "../../domain/edit/private-details";

type PrivateDetailsFieldProps = {
  values: PrivateDetailValues[],
  onChange: (values: PrivateDetailValues[]) => void,
  showErrors: boolean,
  /** The currency a new price starts with (e.g. the last one used). */
  defaultCurrency?: string
};

/**
 * A record's private details as a list: each one's category decides its
 * fields (price, booking reference, personal detail or note). Only
 * planners see them; they are never shared.
 */
export function PrivateDetailsField({
  defaultCurrency = "", onChange, showErrors, values,
}: PrivateDetailsFieldProps) {
  const t = useText("trips.edit.private");
  const setAt = (index: number, patch: Partial<PrivateDetailValues>) => onChange(values.map((detail, at) => (at === index ? { ...detail, ...patch } : detail)));
  const add = (category: PrivateCategory) => onChange([...values, newPrivateDetail(category, category === "price" ? defaultCurrency : "")]);

  return (
    <FieldGroup title={t("title")}>
      <p className="-mt-2 flex items-start gap-2 text-sm text-muted-foreground">
        <LockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {t("hint")}
      </p>
      {values.length > 0 && (
        <ul className="flex flex-col gap-3">
          {values.map((detail, index) => {
            const problem = showErrors ? privateDetailProblem(detail) : null;
            const text = (key: keyof Omit<PrivateDetailValues, "id" | "category">) => ({
              onChange: (value: string) => setAt(index, { [key]: value }), value: detail[key],
            });
            const errorFor = (code: NonNullable<typeof problem>) => (problem === code ? t(code) : undefined);

            return (
              <li key={detail.id} className="flex flex-col gap-3 rounded-xl border border-border bg-background/60 p-3">
                <div className="flex items-center gap-2">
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
                      <TextField error={errorFor("currencyInvalid")} label={t("currency")} maxLength={3} placeholder="NZD" {...text("currency")} />
                    </div>
                    <TextField hint={t("priceLabelHint")} label={t("label")} {...text("label")} />
                    <TextField multiline label={t("note")} rows={2} {...text("note")} />
                  </>
                )}
                {detail.category === "booking_reference" && (
                  <>
                    <TextField error={errorFor("referenceRequired")} label={t("reference")} {...text("reference")} />
                    <TextField hint={t("providerHint")} label={t("provider")} {...text("provider")} />
                    <TextField multiline label={t("note")} rows={2} {...text("note")} />
                  </>
                )}
                {detail.category === "personal" && (
                  <>
                    <TextField error={errorFor("labelRequired")} hint={t("personalLabelHint")} label={t("label")} {...text("label")} />
                    <TextField error={errorFor("valueRequired")} label={t("value")} {...text("value")} />
                  </>
                )}
                {detail.category === "private_note" && <TextField multiline error={errorFor("textRequired")} label={t("text")} {...text("text")} />}
              </li>
            );
          })}
        </ul>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button className="self-start" color="secondary" size="sm" type="button" variant="outline" />}>
          <PlusIcon aria-hidden="true" />
          {t("add")}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {PRIVATE_CATEGORIES.map((category) => <DropdownMenuItem key={category} onClick={() => add(category)}>{t(`categories.${category}`)}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </FieldGroup>
  );
}
