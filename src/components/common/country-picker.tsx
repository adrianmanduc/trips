"use client";

import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, XIcon } from "lucide-react";
import { useLocale } from "next-intl";
import { useMemo, useRef, useState } from "react";

import { useCountryNames } from "@/hooks/use-country-names";
import { useText } from "@/hooks/use-text";
import { COUNTRY_CODES, MAX_TRIP_COUNTRIES } from "@/utils/countries";
import { cn } from "@/utils/styles";

type CountryOption = { code: string, name: string, search: string };

type CountryPickerProps = {
  /** ISO 3166-1 alpha-2 codes, in the order they were picked. */
  value: string[],
  onChange: (codes: string[]) => void,
  /** Field wiring from a `<label>`: goes on the search input. */
  id?: string,
  "aria-describedby"?: string,
  "aria-invalid"?: true,
  className?: string
};

/**
 * Picks several countries: chosen ones show as removable chips, and typing
 * filters the list by name or code. Names are in the reader's language; the
 * value is codes, in the order they were picked.
 */
export function CountryPicker({
  className, id, onChange, value, ...aria
}: CountryPickerProps) {
  const t = useText("common.countryPicker");
  const locale = useLocale();
  const countryName = useCountryNames();
  const anchorRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => COUNTRY_CODES
    .map((code): CountryOption => {
      const name = countryName(code);
      return { code, name, search: `${name} ${code}`.toLocaleLowerCase(locale) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, locale)), [countryName, locale]);

  const byCode = useMemo(() => new Map(options.map((option) => [option.code, option])), [options]);
  const [query, setQuery] = useState("");

  // Best matches first: the exact code ("ro"), then names starting with the
  // text, then names containing it. Filtering itself is Combobox's `filter`.
  const ranked = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale);

    if (!needle) {
      return options;
    }

    const rank = (option: CountryOption) => {
      if (option.code.toLocaleLowerCase(locale) === needle) {
        return 0;
      }

      return option.name.toLocaleLowerCase(locale).startsWith(needle) ? 1 : 2;
    };

    return [...options].sort((a, b) => rank(a) - rank(b));
  }, [locale, options, query]);
  const selected = value.map((code) => byCode.get(code)).filter((option): option is CountryOption => Boolean(option));
  const isFull = selected.length >= MAX_TRIP_COUNTRIES;

  return (
    <Combobox.Root
      multiple
      filter={(option: CountryOption, text) => option.search.includes(text.trim().toLocaleLowerCase(locale))}
      isItemEqualToValue={(a: CountryOption, b: CountryOption) => a.code === b.code}
      itemToStringLabel={(option: CountryOption) => option.name}
      // When full, nothing more can be added, but chips stay removable by keyboard.
      items={isFull ? [] : ranked}
      value={selected}
      onInputValueChange={setQuery}
      onValueChange={(next: CountryOption[]) => onChange(next.slice(0, MAX_TRIP_COUNTRIES).map((option) => option.code))}
    >
      <Combobox.Chips
        ref={anchorRef}
        className={cn(
          `
            flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5
            transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20
            has-aria-invalid:border-destructive sm:min-h-9
          `,
          className,
        )}
      >
        <Combobox.Value>
          {(chosen: CountryOption[]) => chosen.map((option) => (
            <Combobox.Chip
              key={option.code}
              aria-label={option.name}
              className="inline-flex items-center gap-1 rounded-full bg-brand-subtle py-0.5 ps-2.5 pe-1 text-sm text-foreground"
            >
              {option.name}
              <Combobox.ChipRemove
                aria-label={t("remove", { name: option.name })}
                className={`
                  touch-target relative inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-muted-foreground
                  hover:bg-foreground/10 hover:text-foreground
                `}
              >
                <XIcon aria-hidden="true" className="size-3.5" />
              </Combobox.ChipRemove>
            </Combobox.Chip>
          ))}
        </Combobox.Value>
        <Combobox.Input
          {...aria}
          className="h-7 min-w-28 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
          id={id}
          placeholder={selected.length === 0 ? t("placeholder") : t("addMore")}
        />
      </Combobox.Chips>
      <Combobox.Portal>
        <Combobox.Positioner align="start" anchor={anchorRef} className="isolate z-50" sideOffset={4}>
          <Combobox.Popup
            className={`
              flex max-h-[min(20rem,var(--available-height))] w-(--anchor-width) flex-col overflow-hidden rounded-xl
              bg-popover text-popover-foreground shadow-lg ring-1 ring-foreground/10
              transition-[opacity,scale] duration-100 data-ending-style:scale-98 data-ending-style:opacity-0
              data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-none
            `}
          >
            <Combobox.Empty className="px-3 py-6 text-center text-sm text-muted-foreground empty:hidden">
              {isFull ? t("full", { max: MAX_TRIP_COUNTRIES }) : t("empty")}
            </Combobox.Empty>
            <Combobox.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 empty:hidden">
              {(option: CountryOption) => (
                <Combobox.Item
                  key={option.code}
                  className={`
                    flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-base outline-none select-none data-highlighted:bg-accent
                    data-highlighted:text-accent-foreground sm:text-sm pointer-coarse:min-h-11
                  `}
                  value={option}
                >
                  <span className="min-w-0 flex-1 truncate">{option.name}</span>
                  <Combobox.ItemIndicator>
                    <CheckIcon aria-hidden="true" className="size-4 text-brand" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
