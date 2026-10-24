import { z } from "zod";
import { isValidSlug } from "@/lib/slug";

// Public catalog search filters, parsed from the URL (/search, /categories/[slug]).
// Every value is validated here; invalid values fall back to "no filter" instead of erroring,
// so a hand-edited URL never breaks the page. Attribute keys are checked again in the service
// against the category's filterable attributes (the dictionary).

export const SEARCH_SORTS = ["relevance", "price_asc", "price_desc", "newest", "offers"] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];
export const SEARCH_PAGE_SIZE = 24;

const MAX_LIST = 20;
const ATTR_KEY = /^[a-z][a-z0-9_]{0,63}$/;

/**
 * Turkish number input: "." groups thousands, "," is the decimal separator.
 * "1.000" → "1000", "12.999,90" → "12999.90", "12999,9" → "12999.9", "12999.90" → "12999.90".
 */
export function normalizeTrNumber(input: string): string {
  const v = input.trim().replace(/\s/g, "");
  if (v.includes(",")) return v.replace(/\./g, "").replace(",", ".");
  if (/^\d{1,3}(\.\d{3})+$/.test(v)) return v.replace(/\./g, "");
  return v;
}

/** Price filter as decimal text with at most 2 decimals; anything else → undefined. */
const filterPrice = z
  .string()
  .transform(normalizeTrNumber)
  .refine((v) => /^\d{1,10}(\.\d{1,2})?$/.test(v))
  .optional()
  .catch(undefined);

const filterNumber = z
  .string()
  .transform(normalizeTrNumber)
  .refine((v) => /^\d{1,10}(\.\d{1,4})?$/.test(v))
  .optional()
  .catch(undefined);

const flag = z
  .string()
  .transform((v) => v === "1" || v === "true")
  .optional()
  .catch(undefined);

const slugList = z
  .string()
  .transform((v) =>
    [...new Set(v.split(",").map((s) => s.trim().toLowerCase()))].filter(isValidSlug).slice(0, MAX_LIST),
  )
  .optional()
  .catch(undefined);

export const searchFiltersSchema = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .transform((v) => (v === "" ? undefined : v))
    .optional()
    .catch(undefined),
  category: z
    .string()
    .trim()
    .toLowerCase()
    .refine(isValidSlug)
    .optional()
    .catch(undefined),
  brands: slugList,
  minPrice: filterPrice,
  maxPrice: filterPrice,
  inStock: flag,
  multiSeller: flag,
  sort: z.enum(SEARCH_SORTS).default("relevance").catch("relevance"),
  page: z.coerce.number().int().min(1).max(1_000).default(1).catch(1),
});

export type AttributeFilter =
  | { key: string; kind: "values"; values: string[] }
  | { key: string; kind: "bool"; value: boolean }
  | { key: string; kind: "range"; min?: string; max?: string };

export type SearchFilters = z.output<typeof searchFiltersSchema> & { attributes: AttributeFilter[] };

export type RawSearchParams = Record<string, string | string[] | undefined>;

// Checkbox groups in a GET form repeat the parameter (brand=a&brand=b); treat that like "a,b".
const flatten = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(",") : v);

/**
 * URL → validated filters. Attribute filters use `f.<key>` (comma-separated values, or 1/0 for
 * booleans) and `f.<key>.min` / `f.<key>.max` (numbers in the attribute's canonical unit).
 * Which form applies is decided by the service from the attribute's data type.
 */
export function parseSearchParams(raw: RawSearchParams): SearchFilters {
  const flat: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(raw)) flat[k] = flatten(v);

  const base = searchFiltersSchema.parse({
    q: flat.q,
    category: flat.category,
    brands: flat.brand,
    minPrice: flat.min,
    maxPrice: flat.max,
    inStock: flat.stock,
    multiSeller: flat.multi,
    sort: flat.sort,
    page: flat.page,
  });

  const byKey = new Map<string, { values?: string[]; min?: string; max?: string }>();
  for (const [param, value] of Object.entries(flat)) {
    if (!param.startsWith("f.") || value === undefined || value.trim() === "") continue;
    const [, key, bound] = param.split(".");
    if (!key || !ATTR_KEY.test(key)) continue;
    if (byKey.size >= MAX_LIST && !byKey.has(key)) break;
    const entry = byKey.get(key) ?? {};
    if (bound === "min" || bound === "max") {
      const n = filterNumber.parse(value);
      if (n !== undefined) entry[bound] = n;
    } else if (bound === undefined) {
      entry.values = [...new Set(value.split(",").map((s) => s.trim()))]
        .filter((s) => s.length > 0 && s.length <= 100)
        .slice(0, MAX_LIST);
    }
    byKey.set(key, entry);
  }

  const attributes: AttributeFilter[] = [];
  for (const [key, e] of byKey) {
    if (e.min !== undefined || e.max !== undefined) attributes.push({ key, kind: "range", min: e.min, max: e.max });
    else if (e.values && e.values.length > 0) attributes.push({ key, kind: "values", values: e.values });
  }
  return { ...base, attributes };
}

/** Filters → URL params (inverse of parseSearchParams; used for links, chips and pagination). */
export function toSearchParams(f: Partial<SearchFilters>): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.category) p.set("category", f.category);
  if (f.brands?.length) p.set("brand", f.brands.join(","));
  if (f.minPrice) p.set("min", f.minPrice);
  if (f.maxPrice) p.set("max", f.maxPrice);
  if (f.inStock) p.set("stock", "1");
  if (f.multiSeller) p.set("multi", "1");
  for (const a of f.attributes ?? []) {
    if (a.kind === "values") p.set(`f.${a.key}`, a.values.join(","));
    else if (a.kind === "bool") p.set(`f.${a.key}`, a.value ? "1" : "0");
    else {
      if (a.min) p.set(`f.${a.key}.min`, a.min);
      if (a.max) p.set(`f.${a.key}.max`, a.max);
    }
  }
  if (f.sort && f.sort !== "relevance") p.set("sort", f.sort);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  return p;
}
