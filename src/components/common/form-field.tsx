"use client";

import { useId } from "react";

import { useText } from "@/hooks/use-text";

import type { ReactNode } from "react";

type ControlProps = {
  id: string,
  "aria-required"?: true,
  "aria-invalid"?: true,
  "aria-describedby"?: string
};

type FormFieldProps = {
  label: string,
  hint?: string,
  /** Already-translated error; shown under the control and announced with it. */
  error?: string,
  /** Marked as required beside the label from the start, not only once it's left empty. */
  required?: boolean,
  children: (props: ControlProps) => ReactNode
};

/** A label, control, hint and error, wired together by id so screen readers announce them. */
export function FormField({
  children, error, hint, label, required = false,
}: FormFieldProps) {
  const t = useText("common.form");
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {/* "Required" sits beside the label: the field's name stays the label, and `aria-required` tells screen readers. */}
      <div className="flex items-baseline gap-2">
        <label className="text-sm font-medium" htmlFor={id}>{label}</label>
        {required && <span aria-hidden="true" className="text-xs text-muted-foreground">{t("required")}</span>}
      </div>
      {children({
        "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, "aria-required": required || undefined, id,
      })}
      {hint && <p className="text-sm text-muted-foreground" id={hintId}>{hint}</p>}
      {error && <p className="text-sm text-destructive" id={errorId} role="alert">{error}</p>}
    </div>
  );
}
