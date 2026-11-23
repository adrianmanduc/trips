"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useText } from "@/hooks/use-text";
import { cn } from "@/utils/styles";

import { THEMES } from "./providers/theme-provider";

import type { ThemePreference } from "./providers/theme-provider";

const ICONS = { dark: Moon, light: Sun, system: Monitor } as const;

// Nothing to subscribe to: the value only flips from server to client render.
const noop = () => undefined;
const subscribe = () => noop;

/** True after hydration: the stored theme is only known in the browser. */
function useIsHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

function isThemePreference(value: string | undefined): value is ThemePreference {
  return THEMES.includes(value as ThemePreference);
}

/** Light / System / Dark switch. Icon-only; each option has an accessible label. */
export function ThemeToggle({ className }: { className?: string }) {
  const t = useText("common.theme");
  const { setTheme, theme } = useTheme();
  const isHydrated = useIsHydrated();
  const current = isHydrated && isThemePreference(theme) ? [theme] : [];

  return (
    <SegmentedControl<ThemePreference>
      aria-label={t("label")}
      className={cn("p-0.5", className)}
      value={current}
      onValueChange={(next) => {
        // A toggle group allows deselecting; keep the current choice instead.
        if (next[0]) {
          setTheme(next[0]);
        }
      }}
    >
      {(["light", "system", "dark"] as const).map((value) => {
        const Icon = ICONS[value];

        return (
          <SegmentedControlItem
            key={value}
            aria-label={t(value)}
            className="min-h-7 px-2"
            title={t(value)}
            value={value}
          >
            <Icon aria-hidden="true" />
          </SegmentedControlItem>
        );
      })}
    </SegmentedControl>
  );
}
