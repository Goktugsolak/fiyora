import "server-only";
import { callAI, getAIProvider } from "@/server/ai";
import { AI_SEARCH_JSON_SCHEMA, validateAISearch } from "@/server/ai/validate";
import { getDb } from "@/server/db/client";
import { AIUnavailableError } from "@/server/errors";
import {
  parseShoppingQuery,
  type ParsedQuery,
  type QueryBrand,
  type QueryCategory,
} from "@/server/normalization/query";
import type { NormalizationDictionary } from "@/server/normalization/types";
import { loadDictionary } from "@/server/services/normalization";
import type { SearchFilters } from "@/validators/search";

// parseNaturalLanguageSearch (ARCHITECTURE §4.5): AI when configured, the rule-based reader
// otherwise or when the AI call/validation fails. Either way the result is plain search filters
// that searchService validates again.

export type QueryUnderstanding = {
  parsed: ParsedQuery;
  source: "ai" | "rules";
  /** Set when AI was configured but could not be used (timeout, invalid output…). */
  aiFallbackReason?: string;
  /** Attribute keys the model proposed that are not in the category dictionary (dropped). */
  droppedKeys: string[];
};

export type QueryVocabulary = {
  dict: NormalizationDictionary;
  categories: QueryCategory[];
  brands: QueryBrand[];
};

export async function loadQueryVocabulary(): Promise<QueryVocabulary> {
  const db = getDb();
  const [dict, categories, brands] = await Promise.all([
    loadDictionary(db),
    db.category.findMany({
      where: { isActive: true },
      select: {
        id: true,
        slug: true,
        name: true,
        attributes: { where: { isFilterable: true }, select: { attribute: { select: { key: true } } } },
      },
    }),
    db.brand.findMany({ where: { isActive: true }, select: { slug: true, name: true } }),
  ]);
  // Category-specific aliases are stored with the category id; the parser works with slugs.
  const slugById = new Map(categories.map((c) => [c.id, c.slug]));
  return {
    dict: {
      attributes: dict.attributes,
      aliases: dict.aliases.map((a) => ({
        ...a,
        categoryId: a.categoryId ? (slugById.get(a.categoryId) ?? null) : null,
      })),
    },
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      filterableKeys: new Set(c.attributes.map((a) => a.attribute.key)),
    })),
    brands,
  };
}

const SYSTEM_PROMPT = [
  "You convert a Turkish shopping query into search filters for an electronics/retail catalog.",
  "Use only the category slugs, brand slugs and attribute keys listed in the prompt. If something",
  "does not fit, leave it out (null / empty array) — never invent keys, categories or brands.",
  "Prices are in Turkish lira. Put attribute values with their unit as written (e.g. '16 GB').",
  "Words you cannot map go to 'text'. Answer only with the JSON object.",
  "Turkish hints: 'bin' means ×1000 ('30 bin TL' = 30000); 'altı', 'kadar', 'en fazla', 'ucuz' set",
  "maxPrice; 'üstü', 'üzeri', 'en az' set minPrice for prices or min for attributes; 'arası' sets both.",
  "A number with a data/size unit (GB, TB, inç, Hz) is an attribute, never a price.",
  "'en ucuz'/'en düşük fiyat' → price_asc, 'en pahalı' → price_desc, 'en yeni' → newest.",
  "Map words like laptop/notebook → the laptop category, telefon → the phone category.",
  "Purpose words such as 'oyun için' or 'öğrenci için' stay in 'text' unless they map to a listed attribute.",
].join(" ");

function vocabularyPrompt(v: QueryVocabulary, query: string): string {
  const categories = v.categories.map((c) => ({
    slug: c.slug,
    name: c.name,
    attributes: [...c.filterableKeys].map((k) => {
      const a = v.dict.attributes.get(k)!;
      return { key: k, label: a.label, type: a.dataType, unit: a.canonicalUnit, values: a.allowedValues };
    }),
  }));
  return JSON.stringify({
    query,
    categories,
    brands: v.brands,
    sorts: ["relevance", "price_asc", "price_desc", "newest", "offers"],
  });
}

export async function understandQuery(
  query: string,
  vocabulary?: QueryVocabulary,
): Promise<QueryUnderstanding> {
  const v = vocabulary ?? (await loadQueryVocabulary());
  const rules = (): QueryUnderstanding => ({
    parsed: parseShoppingQuery(query, v.dict, v.categories, v.brands),
    source: "rules",
    droppedKeys: [],
  });
  const provider = getAIProvider();
  if (!provider.enabled) return rules();

  try {
    const raw = await callAI("search", (signal) =>
      provider.generateStructured({
        system: SYSTEM_PROMPT,
        prompt: vocabularyPrompt(v, query.slice(0, 200)),
        schemaName: "search_filters",
        jsonSchema: AI_SEARCH_JSON_SCHEMA,
        signal,
      }),
    );
    const { parsed, droppedKeys } = validateAISearch(raw, v.dict, v.categories, v.brands);
    return { parsed, source: "ai", droppedKeys };
  } catch (error) {
    const reason = error instanceof AIUnavailableError ? error.messageKey : "aiInvalidOutput";
    return { ...rules(), aiFallbackReason: reason };
  }
}

/** ParsedQuery → search filters (page 1). */
export function toSearchFilters(p: ParsedQuery): SearchFilters {
  return {
    q: p.q,
    category: p.category,
    brands: p.brands,
    minPrice: p.minPrice,
    maxPrice: p.maxPrice,
    inStock: undefined,
    multiSeller: undefined,
    sort: p.sort ?? "relevance",
    page: 1,
    attributes: p.attributes,
  };
}
