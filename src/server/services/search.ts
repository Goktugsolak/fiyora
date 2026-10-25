import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { DEFAULT_CURRENCY } from "@/lib/money";
import { normalizeSearchText, toPrefixTsQuery } from "@/lib/search-text";
import { getDb } from "@/server/db/client";
import {
  SEARCH_PAGE_SIZE,
  type AttributeFilter,
  type SearchFilters,
  type SearchSort,
} from "@/validators/search";

// Public catalog search (ADR-013, ADR-020). Read-only, published catalog only, no actor needed.
// Matching happens per variant (attribute filters must hold on the same variant), results are
// grouped per product with the lowest active offer price. All SQL is parameterized tagged
// templates; dynamic parts are composed from fixed fragments with Prisma.sql/Prisma.join.

/** Minimum pg_trgm word_similarity for typo/plural tolerance ("novabite" → "novabyte"). */
export const FUZZY_THRESHOLD = 0.5;
/** Shorter queries match too much fuzzily ("ram" ~ "kamera"); they use the prefix FTS only. */
const FUZZY_MIN_LENGTH = 4;
/** NUMBER attributes with at most this many distinct values are offered as checkboxes. */
const NUMBER_VALUES_LIMIT = 12;

export type SearchResultCard = {
  id: string;
  slug: string;
  name: string;
  brand: { name: string; slug: string };
  category: { name: string; slug: string };
  image: { url: string; alt: string; isPlaceholder: boolean } | null;
  /** Lowest active offer of the matching variants, numeric(12,2) as text; null = no active offer. */
  minPrice: string | null;
  currency: string;
  offerCount: number;
  sellerCount: number;
  inStock: boolean;
  variantCount: number;
};

export type FacetAttribute = {
  key: string;
  label: string;
  dataType: "NUMBER" | "TEXT" | "BOOLEAN" | "ENUM";
  unit: string | null;
  /** Checkbox options (ENUM, TEXT, BOOLEAN and NUMBER with few distinct values). */
  options: { value: string; label: string; count: number }[];
  /** Min/max inputs for NUMBER attributes with many distinct values. */
  range: { min: string; max: string } | null;
};

export type SearchFacets = {
  brands: { slug: string; name: string; count: number }[];
  attributes: FacetAttribute[];
};

export type SearchResult = {
  items: SearchResultCard[];
  total: number;
  page: number;
  pageCount: number;
  /** Filters after validation against the dictionary: unknown categories/attributes are dropped. */
  applied: SearchFilters;
  category: { id: string; name: string; slug: string } | null;
  facets: SearchFacets;
};

type AttributeDef = {
  id: string;
  key: string;
  label: string;
  dataType: FacetAttribute["dataType"];
  canonicalUnit: string | null;
};

type MatchedRow = {
  id: string;
  minPrice: string | null;
  offers: number;
  sellers: number;
  inStock: boolean;
  total: number;
};

export async function searchProducts(filters: SearchFilters): Promise<SearchResult> {
  const db = getDb();

  const category = filters.category
    ? await db.category.findFirst({
        where: { slug: filters.category, isActive: true },
        select: { id: true, name: true, slug: true },
      })
    : null;

  const defs = category ? await filterableAttributes(category.id) : [];
  const attributes = sanitizeAttributeFilters(filters.attributes, defs);
  const brandIds = filters.brands?.length
    ? await db.brand.findMany({
        where: { slug: { in: filters.brands }, isActive: true },
        select: { id: true, slug: true },
      })
    : [];

  const tsQuery = filters.q ? toPrefixTsQuery(filters.q) : null;
  const folded = filters.q ? normalizeSearchText(filters.q) : "";
  const applied: SearchFilters = {
    ...filters,
    q: tsQuery ? filters.q : undefined,
    category: category?.slug,
    brands: brandIds.map((b) => b.slug),
    attributes,
  };

  const catCond = category ? categoryScope(category.id) : Prisma.empty;
  const brandCond = brandIds.length
    ? Prisma.sql`AND p.brand_id IN (${Prisma.join(brandIds.map((b) => b.id))})`
    : Prisma.empty;
  const textCond = tsQuery ? textMatch(tsQuery, folded) : Prisma.empty;
  const attrConds = attributes.length
    ? Prisma.join(
        attributes.map((a) =>
          attributeCondition(
            a,
            defs.find((d) => d.key === a.key)!,
          ),
        ),
        " ",
      )
    : Prisma.empty;

  const having: Prisma.Sql[] = [];
  if (applied.minPrice) having.push(Prisma.sql`AND min(l.price) >= ${applied.minPrice}::numeric`);
  if (applied.maxPrice) having.push(Prisma.sql`AND min(l.price) <= ${applied.maxPrice}::numeric`);
  if (applied.inStock) having.push(Prisma.sql`AND coalesce(bool_or(i.quantity > 0), false)`);
  if (applied.multiSeller) having.push(Prisma.sql`AND count(DISTINCT l.seller_id) >= 2`);

  const offset = (filters.page - 1) * SEARCH_PAGE_SIZE;
  const rows = await db.$queryRaw<MatchedRow[]>`
    WITH matched AS (
      SELECT p.id,
             min(l.price) AS min_price,
             count(l.id) AS offers,
             count(DISTINCT l.seller_id) AS sellers,
             coalesce(bool_or(i.quantity > 0), false) AS in_stock
        FROM product p
        JOIN product_variant v ON v.product_id = p.id AND v.is_active
        LEFT JOIN (seller_listing l JOIN seller s ON s.id = l.seller_id AND s.status = 'ACTIVE')
               ON l.variant_id = v.id AND l.status = 'ACTIVE'
        LEFT JOIN inventory i ON i.listing_id = l.id
       WHERE p.status = 'PUBLISHED' ${catCond} ${brandCond} ${textCond} ${attrConds}
       GROUP BY p.id
      HAVING true ${having.length ? Prisma.join(having, " ") : Prisma.empty}
    )
    SELECT m.id,
           m.min_price::text AS "minPrice",
           m.offers::int AS offers,
           m.sellers::int AS sellers,
           m.in_stock AS "inStock",
           count(*) OVER ()::int AS total
      FROM matched m
      JOIN product p ON p.id = m.id
     ORDER BY ${orderBy(filters.sort, tsQuery, folded)}
     LIMIT ${SEARCH_PAGE_SIZE} OFFSET ${offset}`;

  const total = rows[0]?.total ?? (offset > 0 ? await countOnly() : 0);
  const [items, facets] = await Promise.all([toCards(rows), buildFacets(category?.id ?? null, defs)]);
  return {
    items,
    total,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil(total / SEARCH_PAGE_SIZE)),
    applied,
    category,
    facets,
  };

  // A page past the end returns no rows (so no window count); report the real total for paging.
  async function countOnly(): Promise<number> {
    const r = await searchProducts({ ...filters, page: 1 });
    return r.total;
  }
}

function categoryScope(categoryId: string): Prisma.Sql {
  return Prisma.sql`AND p.category_id IN (
    WITH RECURSIVE cat AS (
      SELECT id FROM category WHERE id = ${categoryId}
      UNION ALL
      SELECT c.id FROM category c JOIN cat ON c.parent_id = cat.id
    ) SELECT id FROM cat)`;
}

function textMatch(tsQuery: string, folded: string): Prisma.Sql {
  const fuzzy =
    folded.length >= FUZZY_MIN_LENGTH
      ? Prisma.sql`OR word_similarity(${folded}, p.search_text) >= ${FUZZY_THRESHOLD}`
      : Prisma.empty;
  return Prisma.sql`AND (p.search_vector @@ to_tsquery('simple', ${tsQuery}) ${fuzzy})`;
}

function orderBy(sort: SearchSort, tsQuery: string | null, folded: string): Prisma.Sql {
  switch (sort) {
    case "price_asc":
      return Prisma.sql`m.min_price ASC NULLS LAST, p.name ASC, p.id`;
    case "price_desc":
      return Prisma.sql`m.min_price DESC NULLS LAST, p.name ASC, p.id`;
    case "newest":
      return Prisma.sql`p.created_at DESC, p.id`;
    case "offers":
      return Prisma.sql`m.sellers DESC, m.offers DESC, p.name ASC, p.id`;
    case "relevance":
      return tsQuery
        ? Prisma.sql`(ts_rank_cd(p.search_vector, to_tsquery('simple', ${tsQuery}))
                      + word_similarity(${folded}, p.search_text)) DESC, m.sellers DESC, p.name ASC, p.id`
        : Prisma.sql`m.sellers DESC, p.name ASC, p.id`;
  }
}

function attributeCondition(filter: AttributeFilter, def: AttributeDef): Prisma.Sql {
  const base = Prisma.sql`SELECT 1 FROM product_attribute_value av
                           WHERE av.variant_id = v.id AND av.attribute_id = ${def.id}`;
  switch (filter.kind) {
    case "bool":
      return Prisma.sql`AND EXISTS (${base} AND av.value_bool = ${filter.value})`;
    case "range": {
      const min = filter.min ? Prisma.sql`AND av.value_number >= ${filter.min}::numeric` : Prisma.empty;
      const max = filter.max ? Prisma.sql`AND av.value_number <= ${filter.max}::numeric` : Prisma.empty;
      return Prisma.sql`AND EXISTS (${base} ${min} ${max})`;
    }
    case "values":
      return def.dataType === "NUMBER"
        ? Prisma.sql`AND EXISTS (${base} AND av.value_number IN (${Prisma.join(
            filter.values.map((v) => Prisma.sql`${v}::numeric`),
          )}))`
        : Prisma.sql`AND EXISTS (${base} AND av.value_text IN (${Prisma.join(filter.values)}))`;
  }
}

/**
 * Keeps only filters on the category's filterable attributes and coerces them to the attribute's
 * data type (the URL format is type-agnostic). Unknown keys are dropped, never passed to SQL.
 */
export function sanitizeAttributeFilters(
  filters: AttributeFilter[],
  defs: AttributeDef[],
): AttributeFilter[] {
  const out: AttributeFilter[] = [];
  for (const f of filters) {
    const def = defs.find((d) => d.key === f.key);
    if (!def) continue;
    if (def.dataType === "BOOLEAN") {
      const v = f.kind === "values" ? f.values[0] : f.kind === "bool" ? (f.value ? "1" : "0") : undefined;
      if (v === "1" || v === "0") out.push({ key: f.key, kind: "bool", value: v === "1" });
    } else if (def.dataType === "NUMBER") {
      if (f.kind === "range" && (f.min || f.max)) out.push(f);
      if (f.kind === "values") {
        const nums = f.values.filter((v) => /^\d{1,10}(\.\d{1,4})?$/.test(v));
        if (nums.length) out.push({ key: f.key, kind: "values", values: nums });
      }
    } else if (f.kind === "values") {
      out.push(f);
    }
  }
  return out;
}

async function filterableAttributes(categoryId: string): Promise<AttributeDef[]> {
  const rows = await getDb().categoryAttribute.findMany({
    where: { categoryId, isFilterable: true },
    orderBy: { sortOrder: "asc" },
    select: {
      attribute: { select: { id: true, key: true, label: true, dataType: true, canonicalUnit: true } },
    },
  });
  return rows.map((r) => r.attribute);
}

async function toCards(rows: MatchedRow[]): Promise<SearchResultCard[]> {
  if (rows.length === 0) return [];
  const products = await getDb().product.findMany({
    where: { id: { in: rows.map((r) => r.id) } },
    select: {
      id: true,
      slug: true,
      name: true,
      brand: { select: { name: true, slug: true } },
      category: { select: { name: true, slug: true } },
      images: {
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { url: true, alt: true, isPlaceholder: true },
      },
      _count: { select: { variants: { where: { isActive: true } } } },
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  return rows.flatMap((r) => {
    const p = byId.get(r.id);
    if (!p) return [];
    return [
      {
        id: p.id,
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        category: p.category,
        image: p.images[0] ?? null,
        minPrice: r.minPrice,
        currency: DEFAULT_CURRENCY,
        offerCount: r.offers,
        sellerCount: r.sellers,
        inStock: r.inStock,
        variantCount: p._count.variants,
      },
    ];
  });
}

async function buildFacets(categoryId: string | null, defs: AttributeDef[]): Promise<SearchFacets> {
  const db = getDb();
  const catCond = categoryId ? categoryScope(categoryId) : Prisma.empty;

  const brands = await db.$queryRaw<SearchFacets["brands"]>`
    SELECT b.slug, b.name, count(*)::int AS count
      FROM product p
      JOIN brand b ON b.id = p.brand_id AND b.is_active
     WHERE p.status = 'PUBLISHED' ${catCond}
     GROUP BY b.slug, b.name
     ORDER BY b.name`;

  if (defs.length === 0) return { brands, attributes: [] };

  const values = await db.$queryRaw<{ attributeId: string; value: string; label: string; count: number }[]>`
    SELECT av.attribute_id AS "attributeId",
           coalesce(av.value_text, trim_scale(av.value_number)::text,
                    CASE WHEN av.value_bool THEN '1' ELSE '0' END) AS value,
           min(av.display_value) AS label,
           count(DISTINCT p.id)::int AS count
      FROM product_attribute_value av
      JOIN product_variant v ON v.id = av.variant_id AND v.is_active
      JOIN product p ON p.id = v.product_id AND p.status = 'PUBLISHED'
     WHERE av.attribute_id IN (${Prisma.join(defs.map((d) => d.id))}) ${catCond}
     GROUP BY av.attribute_id, 2
     ORDER BY av.attribute_id, min(av.value_number) NULLS LAST, count(DISTINCT p.id) DESC, 2`;

  const attributes: FacetAttribute[] = [];
  for (const def of defs) {
    const opts = values.filter((v) => v.attributeId === def.id);
    if (opts.length === 0) continue;
    const options = opts.map(({ value, label, count }) => ({ value, label, count }));
    if (def.dataType === "NUMBER" && options.length > NUMBER_VALUES_LIMIT) {
      attributes.push({
        key: def.key,
        label: def.label,
        dataType: def.dataType,
        unit: def.canonicalUnit,
        options: [],
        range: { min: options[0]!.value, max: options.at(-1)!.value },
      });
    } else {
      attributes.push({
        key: def.key,
        label: def.label,
        dataType: def.dataType,
        unit: def.canonicalUnit,
        options: options.slice(0, 30),
        range: null,
      });
    }
  }
  return { brands, attributes };
}
