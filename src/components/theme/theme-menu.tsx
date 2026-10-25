"use client";

import { MonitorIcon, MoonIcon, PaletteIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { PALETTES, setPalette, usePalette, type Palette } from "./palette";

// Swatch colors are tokens (globals.css), one per palette.
const SWATCH: Record<Palette, string> = {
  petrol: "bg-(--swatch-petrol)",
  bordo: "bg-(--swatch-bordo)",
  yesil: "bg-(--swatch-yesil)",
  mavi: "bg-(--swatch-mavi)",
};

const MODES = [
  { value: "light", icon: SunIcon },
  { value: "dark", icon: MoonIcon },
  { value: "system", icon: MonitorIcon },
] as const;

/** Theme menu: light/dark/system (next-themes) and the color palette. */
export function ThemeMenu({ className }: { className?: string }) {
  const t = useTranslations("nav.theme");
  const { theme, setTheme } = useTheme();
  const palette = usePalette();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className={cn("shrink-0", className)}
          aria-label={t("menu")}
          title={t("menu")}
        >
          <PaletteIcon className="size-5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>{t("mode")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
          {MODES.map(({ value, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon aria-hidden="true" />
              {t(value)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t("palette")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={palette} onValueChange={(v) => setPalette(v as Palette)}>
          {PALETTES.map((p) => (
            <DropdownMenuRadioItem key={p} value={p}>
              <span className={cn("size-4 rounded-full ring-1 ring-border", SWATCH[p])} aria-hidden="true" />
              {t(`palettes.${p}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
