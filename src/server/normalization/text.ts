import { normalizeSearchText } from "@/lib/search-text";

/**
 * Folding used for alias and value matching: lowercase, Turkish-safe accent removal (same as the
 * search key), separators (":", "_", "-", "/", "(", ")") turned into spaces, whitespace collapsed.
 * "RAM_Kapasitesi:" → "ram kapasitesi", "Ekran Boyutu (inç)" → "ekran boyutu inc".
 */
export function foldText(input: string): string {
  return (
    normalizeSearchText(input)
      .replace(/[:_/()[\]{}|;]+/g, " ")
      // Dashes between words or standing alone become spaces; "-8" and "13700-h" keep theirs.
      .replace(/(?<=\p{L})-(?=\p{L})|\s-\s/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** Value cleanup that keeps the original letters: trims and collapses whitespace. */
export function cleanValue(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

/** Finds `needle` as whole words in `haystack` (both folded). Returns the index or -1. */
export function findWords(haystack: string, needle: string): number {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, "u");
  const m = re.exec(haystack);
  return m ? m.index : -1;
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
