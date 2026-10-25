// Search key shared by the app and the database (ADR-013, ADR-020).
// Must produce the same result as SQL `lower(unaccent(x))` (search_fold) for Turkish text:
//   "Şarj" → "sarj", "İPHONE" → "iphone", "Işık" → "isik", "kılıf" → "kilif".
// Kept in sync with the database by tests/integration/search.test.ts.

const MAX_TOKENS = 8;

export function normalizeSearchText(input: string): string {
  return (
    input
      // ı and İ have no decomposition; map them before stripping marks.
      .replace(/ı/g, "i")
      .replace(/İ/g, "I")
      .normalize("NFD")
      .replace(/\p{M}+/gu, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** Folded word tokens (letters/digits only), at most MAX_TOKENS. */
export function searchTokens(input: string): string[] {
  return normalizeSearchText(input)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, MAX_TOKENS);
}

/**
 * Prefix tsquery text for to_tsquery('simple', …): every token must match ("16 gb" → "16:* & gb:*").
 * Tokens contain only letters and digits, so no tsquery operator can be injected; the string is
 * still passed as a bound parameter. Returns null when nothing searchable is left.
 */
export function toPrefixTsQuery(input: string): string | null {
  const tokens = searchTokens(input);
  return tokens.length === 0 ? null : tokens.map((t) => `${t}:*`).join(" & ");
}
