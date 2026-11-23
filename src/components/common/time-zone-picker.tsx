"use client";

import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronsUpDownIcon, SearchIcon } from "lucide-react";
import { useMemo } from "react";

import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";
import { listTimeZones } from "@/utils/time-zones";

import type { TimeZoneOption } from "@/utils/time-zones";
import type { ComponentProps } from "react";

type TimeZonePickerProps = Omit<ComponentProps<"button">, "value" | "onChange"> & {
  /** IANA id, e.g. `Europe/Bucharest`. */
  value: string,
  onChange: (timeZone: string) => void
};

const label = (zone: TimeZoneOption) => `${zone.city} (${zone.offset})`;

/**
 * A searchable time zone list: "Bucharest (GMT+2)", with the region beneath.
 * Search matches city, region, id or offset ("bucharest", "europe",
 * "gmt+2"). The trigger takes field props (`id`, `aria-*`) so a `<label>`
 * points at it.
 */
export function TimeZonePicker({
  className, onChange, value, ...triggerProps
}: TimeZonePickerProps) {
  const t = useText("common.timeZonePicker");
  const zones = useMemo(() => listTimeZones(value), [value]);
  const selected = zones.find((zone) => zone.id === value) ?? null;

  return (
    <Combobox.Root
      filter={(zone: TimeZoneOption, query) => zone.search.includes(query.trim().toLowerCase())}
      isItemEqualToValue={(a: TimeZoneOption, b: TimeZoneOption) => a.id === b.id}
      itemToStringLabel={label}
      items={zones}
      value={selected}
      onValueChange={(zone) => zone && onChange(zone.id)}
    >
      <Combobox.Trigger
        render={(
          <button
            {...triggerProps}
            className={cn(
              `
                flex h-10 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-start
                text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-2
                focus-visible:ring-ring/20 data-popup-open:border-ring sm:h-9 sm:text-sm
              `,
              className,
            )}
            type="button"
          />
        )}
      >
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted-foreground")}>
          {selected ? (
            <>
              {selected.city}
              {" "}
              <span className="text-muted-foreground">
                (
                {selected.offset}
                )
              </span>
            </>
          ) : t("placeholder")}
        </span>
        <ChevronsUpDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner align="start" className="isolate z-50" sideOffset={4}>
          <Combobox.Popup
            className={`
              flex max-h-[min(24rem,var(--available-height))] w-(--anchor-width) min-w-72 origin-(--transform-origin) flex-col
              overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10
              transition-[opacity,scale] duration-100 data-ending-style:scale-98 data-ending-style:opacity-0
              data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-none
            `}
          >
            <div className="flex items-center gap-2 border-b border-border/70 px-3">
              <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <Combobox.Input
                className="h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:h-10 sm:text-sm"
                placeholder={t("search")}
              />
            </div>
            <Combobox.Empty className="px-3 py-6 text-center text-sm text-muted-foreground empty:hidden">
              {t("empty")}
            </Combobox.Empty>
            <Combobox.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 empty:hidden">
              {(zone: TimeZoneOption) => (
                <Combobox.Item
                  key={zone.id}
                  className={`
                    flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 outline-none select-none
                    data-highlighted:bg-accent data-highlighted:text-accent-foreground pointer-coarse:min-h-11
                  `}
                  value={zone}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-base sm:text-sm">
                      {zone.city}
                      {" "}
                      <span className="text-muted-foreground">
                        (
                        {zone.offset}
                        )
                      </span>
                    </span>
                    {zone.region && <span className="truncate text-xs text-muted-foreground">{zone.region}</span>}
                  </span>
                  <Combobox.ItemIndicator>
                    <CheckIcon aria-hidden="true" className="size-4" />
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
