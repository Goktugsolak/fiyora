// Shared by the server layout (pre-paint script) and the client palette store (ADR-028).
// No "use client": a client module would turn these constants into client references.

export const PALETTES = ["petrol", "bordo", "yesil", "mavi"] as const;
export type Palette = (typeof PALETTES)[number];

export const DEFAULT_PALETTE: Palette = "petrol";
export const PALETTE_STORAGE_KEY = "palette";

/** Inline <head> script: applies the stored palette before first paint (no flash). */
export const PALETTE_SCRIPT = `try{var p=localStorage.getItem("${PALETTE_STORAGE_KEY}");if(${JSON.stringify(
  PALETTES.filter((p) => p !== DEFAULT_PALETTE),
)}.indexOf(p)>-1)document.documentElement.dataset.palette=p}catch(e){}`;
