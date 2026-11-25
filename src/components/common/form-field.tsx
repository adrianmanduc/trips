"use client";

import { useId } from "react";

import type { ReactNode } from "react";

type ControlProps = {
  id: string,
  "aria-invalid"?: true,
  "aria-describedby"?: string
};

type FormFieldProps = {
  label: string,
  hint?: string,
  /** Already-translated error; shown under the control and announced with it. */
  error?: string,
  children: (props: ControlProps) => ReactNode
};

/** A label, control, hint and error, wired together by id so screen readers announce them. */
export function FormField({ children, error, hint, label }: FormFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label className="text-sm font-medium" htmlFor={id}>{label}</label>
      {children({ "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, id })}
      {hint && <p className="text-sm text-muted-foreground" id={hintId}>{hint}</p>}
      {error && <p className="text-sm text-destructive" id={errorId} role="alert">{error}</p>}
    </div>
  );
}
