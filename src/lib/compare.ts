// Shared by the compare service (server) and the localStorage list (client). ADR-009.
export const MAX_COMPARE = 4;

/** "a,b,,c" → unique, non-empty ids, at most MAX_COMPARE. */
export function parseCompareIds(raw: string | string[] | undefined): string[] {
  const text = Array.isArray(raw) ? raw.join(",") : (raw ?? "");
  return [...new Set(text.split(",").map((s) => s.trim()))]
    .filter((s) => s.length > 0 && s.length <= 64)
    .slice(0, MAX_COMPARE);
}
