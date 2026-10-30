"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_PALETTE, PALETTE_STORAGE_KEY, PALETTES, type Palette } from "./palette-config";

// Color palette (ADR-028): a data-palette attribute on <html>, tokens in globals.css. Independent of
// light/dark (next-themes). The choice lives in localStorage; PALETTE_SCRIPT applies it before paint.

export { PALETTES, type Palette };

const STORAGE_KEY = PALETTE_STORAGE_KEY;
const DEFAULT = DEFAULT_PALETTE;
const EVENT = "palettechange";

const isPalette = (v: unknown): v is Palette => PALETTES.includes(v as Palette);

function read(): Palette {
  const v = document.documentElement.dataset.palette;
  return isPalette(v) ? v : DEFAULT;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

export function setPalette(palette: Palette) {
  if (palette === DEFAULT) delete document.documentElement.dataset.palette;
  else document.documentElement.dataset.palette = palette;
  try {
    localStorage.setItem(STORAGE_KEY, palette);
  } catch {
    // Storage may be blocked (private mode); the palette still applies for this page view.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function usePalette(): Palette {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}
