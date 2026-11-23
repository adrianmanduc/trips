"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useText } from "@/hooks/use-text";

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

/**
 * Light / Dark / Match system, as one icon button that opens a menu. The
 * button shows the chosen option (system until hydrated, so server and client
 * render the same thing).
 */
export function ThemeMenu({ className }: { className?: string }) {
  const t = useText("common.theme");
  const { setTheme, theme } = useTheme();
  const isHydrated = useIsHydrated();
  const current: ThemePreference = isHydrated && isThemePreference(theme) ? theme : "system";
  const CurrentIcon = ICONS[current];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={(
          <Button
            iconOnly
            aria-label={t("buttonLabel", { current: t(current) })}
            className={className}
            variant="ghost"
          />
        )}
      >
        <CurrentIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        <DropdownMenuRadioGroup value={current} onValueChange={(value) => isThemePreference(value) && setTheme(value)}>
          {(["light", "dark", "system"] as const).map((value) => {
            const Icon = ICONS[value];

            return (
              <DropdownMenuRadioItem key={value} value={value}>
                <Icon aria-hidden="true" />
                {t(value)}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
