import "server-only";
import { searchTokens } from "@/lib/search-text";
import { correctTokens } from "@/lib/spell";
import { getDb } from "@/server/db/client";
import { CATEGORY_KEYWORDS } from "@/server/normalization/query";
import { toSearchFilters, understandQuery } from "@/server/services/query-understanding";
import { searchProducts, type SearchResult } from "@/server/services/search";
import type { SearchFilters } from "@/validators/search";

// Zero-result recovery for the public search page. Read-only, published catalog only.
//  1. Spelling: each unknown word is corrected to the closest catalog word ("tabelt" → "tablet").
//  2. Interpretation: the (corrected) query is read into category/brand/attribute filters by
//     understandQuery (AI when configured, rules otherwise), e.g. "laptop" → laptop category.
// The page shows which step was used; nothing is changed silently.

export type SearchCorrection =
  | { kind: "spelling"; from: string; to: string }
  | { kind: "interpreted"; from: string; source: "ai" | "rules" };

const LEXICON_TTL_MS = 10 * 60 * 1000;
let lexiconCache: { words: Map<string, number>; expires: number } | null = null;

/** Folded catalog words (published products' search text + category keywords) → product count. */
async function loadLexicon(): Promise<Map<string, number>> {
  if (lexiconCache && lexiconCache.expires > Date.now()) return lexiconCache.words;
  const rows = await getDb().$queryRaw<{ word: string; freq: number }[]>`
    SELECT w AS word, count(DISTINCT p.id)::int AS freq
      FROM product p, regexp_split_to_table(p.search_text, '[^a-z0-9]+') AS w
     WHERE p.status = 'PUBLISHED' AND length(w) >= 3
     GROUP BY w`;
  const words = new Map(rows.map((r) => [r.word, r.freq]));
  for (const phrase of Object.values(CATEGORY_KEYWORDS).flat()) {
    for (const w of phrase.split(" ")) if (w.length >= 3 && !words.has(w)) words.set(w, 1);
  }
  lexiconCache = { words, expires: Date.now() + LEXICON_TTL_MS };
  return words;
}

export async function searchWithCorrection(
  filters: SearchFilters,
): Promise<{ result: SearchResult; correction: SearchCorrection | null }> {
  const result = await searchProducts(filters);
  const q = result.applied.q;
  if (result.total > 0 || !q || filters.page > 1) return { result, correction: null };

  const corrected = correctTokens(searchTokens(q), await loadLexicon())?.join(" ");
  if (corrected) {
    const retry = await searchProducts({ ...filters, q: corrected });
    if (retry.total > 0) return { result: retry, correction: { kind: "spelling", from: q, to: corrected } };
  }

  // Interpretation only when the user has not narrowed the search with filters already.
  if (filters.category || filters.brands?.length || filters.attributes.length) {
    return { result, correction: null };
  }
  const understood = await understandQuery(corrected ?? q).catch(() => null);
  const parsed = understood?.parsed;
  if (!parsed || !parsed.understood.some((u) => u.kind !== "text")) return { result, correction: null };
  let interpreted = await searchProducts({ ...toSearchFilters(parsed), sort: filters.sort });
  // Leftover free text may still match nothing; the structured part alone is the better answer.
  if (interpreted.total === 0 && parsed.q) {
    interpreted = await searchProducts({
      ...toSearchFilters({ ...parsed, q: undefined }),
      sort: filters.sort,
    });
  }
  if (interpreted.total === 0) return { result, correction: null };
  return { result: interpreted, correction: { kind: "interpreted", from: q, source: understood.source } };
}
