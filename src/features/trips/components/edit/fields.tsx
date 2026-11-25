"use client";

import {
  ArrowDownIcon, ArrowUpIcon, ChevronRightIcon, PlusIcon, XIcon
} from "lucide-react";
import {
  createContext, useContext, useId, useState
} from "react";

import { FormField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { isHttpUrl } from "../../domain/edit/record-changes";
import { TRIP_DOCUMENT_LIMITS } from "../../schema/limits";

import type { LinkValue } from "../../domain/edit/record-changes";
import type { ReactNode } from "react";

type BaseFieldProps = { label: string, hint?: string, error?: string, required?: boolean };

/** A labelled text input, or a textarea with `multiline`. 16px text on phones so iOS never zooms. */
export function TextField({
  error, hint, inputMode, label, maxLength, multiline = false, onChange, placeholder, required, rows = 3, value,
}: BaseFieldProps & {
  value: string,
  onChange: (value: string) => void,
  placeholder?: string,
  multiline?: boolean,
  rows?: number,
  maxLength?: number,
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
}) {
  return (
    <FormField error={error} hint={hint} label={label} required={required}>
      {(control) => (multiline
        ? (
          <Textarea
            {...control}
            className="text-base sm:text-sm"
            maxLength={maxLength}
            placeholder={placeholder}
            rows={rows}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        )
        : (
          <Input
            {...control}
            className="text-base sm:text-sm"
            inputMode={inputMode}
            maxLength={maxLength}
            placeholder={placeholder}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        ))}
    </FormField>
  );
}

/** A labelled calendar date (`YYYY-MM-DD`), using the device's own date picker. */
export function DateInputField({
  error, hint, label, onChange, required, value,
}: BaseFieldProps & { value: string, onChange: (value: string) => void }) {
  return (
    <FormField error={error} hint={hint} label={label} required={required}>
      {(control) => <Input {...control} className="text-base sm:text-sm" type="date" value={value} onChange={(event) => onChange(event.target.value)} />}
    </FormField>
  );
}

/** A labelled time of day (`HH:MM`), using the device's own time picker. */
export function TimeInputField({
  error, hint, label, onChange, required, value,
}: BaseFieldProps & { value: string, onChange: (value: string) => void }) {
  return (
    <FormField error={error} hint={hint} label={label} required={required}>
      {(control) => <Input {...control} className="text-base sm:text-sm" type="time" value={value} onChange={(event) => onChange(event.target.value)} />}
    </FormField>
  );
}

export type { LinkValue } from "../../domain/edit/record-changes";

/** Links as label + address rows: edit, reorder, remove, add. Rows without an address are dropped on save. */
export function LinksField({
  error, hint, label, onChange, values,
}: { label: string, values: LinkValue[], onChange: (values: LinkValue[]) => void, error?: string, hint?: string }) {
  const tPlace = useText("trips.edit.place");
  const max = TRIP_DOCUMENT_LIMITS.links;
  const t = useText("trips.edit");
  const setRow = (index: number, patch: Partial<LinkValue>) => onChange(values.map((link, at) => (at === index ? { ...link, ...patch } : link)));
  const rows = useRowKeys(values.length);
  const errorId = useId();
  // With an error, the addresses that caused it are marked, so a blocked Save can focus the first.
  const invalidAt = (link: LinkValue) => Boolean(error) && link.url.trim() !== "" && !isHttpUrl(link.url);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {hint && <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>}
      {values.map((link, index) => (
        <div key={rows.keys[index]} className="flex items-start gap-1">
          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Input
              aria-label={t("linkLabel")}
              className="text-base sm:text-sm"
              placeholder={t("linkLabel")}
              value={link.label}
              onChange={(event) => setRow(index, { label: event.target.value })}
            />
            <Input
              aria-describedby={invalidAt(link) ? errorId : undefined}
              aria-invalid={invalidAt(link) || undefined}
              aria-label={t("linkUrl")}
              className="text-base sm:text-sm"
              inputMode="url"
              placeholder="https://"
              value={link.url}
              onChange={(event) => setRow(index, { url: event.target.value })}
            />
          </div>
          <RowControls
            index={index}
            label={link.label || link.url || t("link")}
            length={values.length}
            onMove={(from, to) => {
              rows.move(from, to);
              onChange(moveInList(values, from, to));
            }}
            onRemove={() => {
              rows.remove(index);
              onChange(values.filter((_, at) => at !== index));
            }}
          />
        </div>
      ))}
      {error && <p className="text-sm text-destructive" id={errorId} role="alert">{error}</p>}
      {values.length < max
        ? (
          <Button
            className="self-start"
            color="secondary"
            size="sm"
            type="button"
            variant="ghost"
            onClick={() => onChange([...values, { label: "", url: "" }])}
          >
            <PlusIcon aria-hidden="true" />
            {t("addLink")}
          </Button>
        )
        : <p className="text-sm text-muted-foreground">{tPlace("max", { max })}</p>}
    </div>
  );
}

const NONE = "__none__";

export type SelectOption = {
  value: string,
  label: string,
  /** Shown before the label, in the list and on the field (e.g. a colour dot). */
  leading?: ReactNode
};

function OptionLabel({ option }: { option: SelectOption }) {
  return option.leading
    ? (
      <span className="flex min-w-0 items-center gap-2">
        {option.leading}
        <span className="truncate">{option.label}</span>
      </span>
    )
    : option.label;
}

/** A labelled select; with `noneLabel`, an extra first option clears the value (`""`). */
export function SelectField({
  error, hint, label, noneLabel, onChange, options, required, value,
}: BaseFieldProps & {
  value: string,
  onChange: (value: string) => void,
  options: SelectOption[],
  noneLabel?: string
}) {
  const items = noneLabel ? [{ label: noneLabel, value: NONE }, ...options] : options;

  return (
    <FormField error={error} hint={hint} label={label} required={required}>
      {(control) => (
        <Select
          items={items}
          value={value || (noneLabel ? NONE : null)}
          onValueChange={(next) => onChange(!next || next === NONE ? "" : String(next))}
        >
          <SelectTrigger {...control} className="text-base sm:text-sm">
            {items.some((item) => "leading" in item && item.leading)
              ? (
                <SelectValue>
                  {(selected: string | null) => {
                    const item = items.find((candidate) => candidate.value === selected) as SelectOption | undefined;

                    return item && <OptionLabel option={item} />;
                  }}
                </SelectValue>
              )
              : <SelectValue />}
          </SelectTrigger>
          {/* Opens under the field and scrolls past ~8 options, so a long list (e.g. 40 places) never covers the sheet. */}
          <SelectContent alignItemWithTrigger={false} className="max-h-[min(20rem,var(--available-height))] scrollbar-subtle">
            {items.map((item) => <SelectItem key={item.value} value={item.value}><OptionLabel option={item} /></SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );
}

/** An on/off setting with its explanation. */
export function SwitchRow({
  checked, description, label, onChange,
}: { label: string, description?: string, checked: boolean, onChange: (checked: boolean) => void }) {
  return <Switch checked={checked} color="brand" description={description} label={label} onCheckedChange={onChange} />;
}

/** A group of fields under a small heading inside an edit sheet. */
export function FieldGroup({ children, title }: { title: string, children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-4 border-t border-border/70 pt-5 first:border-t-0 first:pt-0">
      <legend className="mb-1 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

function hasContent(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasContent);
  }

  return typeof value === "string" ? value.trim() !== "" : Boolean(value);
}

/**
 * How many of these form values hold something (text, a choice, a ticked box,
 * a list with a non-blank entry). Pass links as their addresses: rows without
 * one are dropped on save.
 */
export function filledCount(values: readonly unknown[]): number {
  return values.filter(hasContent).length;
}

/**
 * Bumped by the record sheet on each Save that stops on a problem, so every
 * More details holding one opens again, even one the user had closed.
 */
export const BlockedSaveContext = createContext(0);

/**
 * The rarer fields of a sheet, folded away so a quick edit sees only the
 * common ones. Closed by default, saying how many of its fields are filled;
 * it opens by itself when one of them has a problem (`hasError`) and on each
 * blocked Save, so Save never fails on something hidden.
 */
export function MoreDetails({
  children, filled, hasError = false, icon, label, summary,
}: {
  filled: number,
  hasError?: boolean,
  /** Defaults to "More details". */
  label?: string,
  /** What the closed fold says instead of "N filled". */
  summary?: string,
  /** Shown before the label, e.g. a lock for private details. */
  icon?: ReactNode,
  children: ReactNode
}) {
  const t = useText("trips.edit");
  const id = useId();
  const blockedSaves = useContext(BlockedSaveContext);
  const [isOpen, setOpen] = useState(hasError);
  // Opens when a problem appears or a Save is blocked on one, then stays open: fixing the
  // field must not fold it away mid-typing, and the user can still close it by hand.
  const [seen, setSeen] = useState({ blockedSaves, hasError });

  if (seen.blockedSaves !== blockedSaves || seen.hasError !== hasError) {
    setSeen({ blockedSaves, hasError });

    if (hasError) {
      setOpen(true);
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-4 border-t border-border/70 pt-4">
      <button
        aria-controls={isOpen ? id : undefined}
        aria-expanded={isOpen}
        className={`
          -mx-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-start text-sm font-semibold outline-none
          hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring
        `}
        type="button"
        onClick={() => setOpen((open) => !open)}
      >
        <ChevronRightIcon
          aria-hidden="true"
          className={cn("size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", isOpen && "rotate-90")}
        />
        {icon}
        {label ?? t("moreDetails")}
        {!isOpen && filled > 0 && <span className="text-xs font-normal text-muted-foreground">{summary ?? t("moreFilled", { count: filled })}</span>}
      </button>
      {isOpen && (
        <div className="flex min-w-0 flex-col gap-5" id={id}>
          {children}
        </div>
      )}
    </section>
  );
}

/** Up and down buttons for one row of an ordered list; the ends are disabled. */
export function MoveButtons({
  disabled = false, downLabel, index, length, onMove, upLabel,
}: { index: number, length: number, upLabel: string, downLabel: string, onMove: (from: number, to: number) => void, disabled?: boolean }) {
  return (
    <>
      <Button
        iconOnly
        aria-label={upLabel}
        color="secondary"
        disabled={disabled || index === 0}
        type="button"
        variant="ghost"
        onClick={() => onMove(index, index - 1)}
      >
        <ArrowUpIcon aria-hidden="true" />
      </Button>
      <Button
        iconOnly
        aria-label={downLabel}
        color="secondary"
        disabled={disabled || index === length - 1}
        type="button"
        variant="ghost"
        onClick={() => onMove(index, index + 1)}
      >
        <ArrowDownIcon aria-hidden="true" />
      </Button>
    </>
  );
}

/** Buttons that move a row up or down, or remove it. */
export function RowControls({
  index, label, length, onMove, onRemove,
}: { index: number, length: number, label: string, onMove: (from: number, to: number) => void, onRemove: () => void }) {
  const t = useText("trips.edit");

  return (
    <div className="flex shrink-0 gap-1">
      <MoveButtons downLabel={t("moveDown", { item: label })} index={index} length={length} upLabel={t("moveUp", { item: label })} onMove={onMove} />
      <Button
        iconOnly
        aria-label={t("remove", { item: label })}
        color="secondary"
        type="button"
        variant="ghost"
        onClick={onRemove}
      >
        <XIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

let nextRowKey = 0;
const newRowKey = () => `row-${(nextRowKey += 1)}`;

/**
 * Stable React keys for the rows of an editable list, so moving or removing
 * a row keeps focus and field state with that row instead of its position.
 * Call `move` / `remove` alongside the list change; rows added (here or by a
 * restored draft) get new keys, and a shorter list drops keys from the end.
 */
export function useRowKeys(length: number) {
  const [keys, setKeys] = useState(() => Array.from({ length }, newRowKey));
  let current = keys;

  // Adopt a length change made elsewhere during render (React's derived-state pattern).
  if (keys.length !== length) {
    current = length > keys.length ? [...keys, ...Array.from({ length: length - keys.length }, newRowKey)] : keys.slice(0, length);
    setKeys(current);
  }

  return {
    keys: current,
    move: (from: number, to: number) => setKeys((list) => moveInList(list, from, to)),
    remove: (index: number) => setKeys((list) => list.filter((_, at) => at !== index)),
  };
}

/** Moves one entry of a list to another position. */
export function moveInList<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) {
    return list;
  }

  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  return next;
}

/**
 * An ordered list of short texts (e.g. optional ideas): edit, reorder,
 * remove, add, up to `max`. Text typed into the add field and not added yet
 * is added when the field loses focus, so tapping Save keeps it.
 */
export function TextListField({
  addLabel, label, max, onChange, placeholder, values,
}: { label: string, values: string[], onChange: (values: string[]) => void, addLabel: string, max: number, placeholder?: string }) {
  const tPlace = useText("trips.edit.place");
  const [draft, setDraft] = useState("");
  const rows = useRowKeys(values.length);

  const add = () => {
    if (draft.trim()) {
      onChange([...values, draft.trim()]);
      setDraft("");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {values.length > 0 && (
        <ul className="flex flex-col gap-2">
          {values.map((value, index) => (
            <li key={rows.keys[index]} className="flex items-start gap-1">
              <Textarea
                aria-label={`${label} ${index + 1}`}
                className="min-h-10 flex-1 text-base sm:text-sm"
                rows={1}
                value={value}
                onChange={(event) => onChange(values.map((current, at) => (at === index ? event.target.value : current)))}
              />
              <RowControls
                index={index}
                label={value}
                length={values.length}
                onMove={(from, to) => {
                  rows.move(from, to);
                  onChange(moveInList(values, from, to));
                }}
                onRemove={() => {
                  rows.remove(index);
                  onChange(values.filter((_, at) => at !== index));
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {values.length < max
        ? (
          <div className="flex gap-2">
            <Input
              aria-label={addLabel}
              className="text-base sm:text-sm"
              placeholder={placeholder}
              value={draft}
              onBlur={add}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  add();
                }
              }}
            />
            <Button color="secondary" disabled={!draft.trim()} type="button" variant="outline" onClick={add}>
              <PlusIcon aria-hidden="true" />
              {addLabel}
            </Button>
          </div>
        )
        : <p className="text-sm text-muted-foreground">{tPlace("max", { max })}</p>}
    </div>
  );
}
