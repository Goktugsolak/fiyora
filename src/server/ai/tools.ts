import "server-only";
import { z } from "zod";
import { isValidSlug } from "@/lib/slug";
import { toMoney } from "@/lib/money";
import { validateAISearch } from "@/server/ai/validate";
import { parseShoppingQuery } from "@/server/normalization/query";
import { getPublishedProduct, type ProductDetail } from "@/server/services/catalog";
import { getComparison } from "@/server/services/compare";
import { getProductPriceHistory } from "@/server/services/price-history";
import { toSearchFilters, type QueryVocabulary } from "@/server/services/query-understanding";
import { searchProducts, type SearchResultCard } from "@/server/services/search";
import { SEARCH_SORTS } from "@/validators/search";
import type { ToolDefinition } from "./provider";

// Assistant tools (ARCHITECTURE §4.6): read-only, published catalog only, no user data. Inputs are
// validated with Zod; outputs come from the service layer. Product cards shown in the UI are built
// from these results, never from the model's text.

export type ToolResult = { content: unknown; cards: SearchResultCard[] };

type Tool<S extends z.ZodType> = ToolDefinition & {
  input: S;
  run: (input: z.output<S>, vocabulary: QueryVocabulary) => Promise<ToolResult>;
};

const slug = z.string().max(120).refine(isValidSlug, "invalid slug");

export function cardFromDetail(p: ProductDetail): SearchResultCard {
  const offers = p.variants.flatMap((v) => v.offers);
  const lowest = offers.reduce<(typeof offers)[number] | undefined>(
    (min, o) => (!min || toMoney(o.price).lessThan(min.price) ? o : min),
    undefined,
  );
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category: p.category,
    image: p.images[0] ?? null,
    minPrice: lowest?.price ?? null,
    currency: lowest?.currency ?? "TRY",
    offerCount: offers.length,
    sellerCount: new Set(offers.map((o) => o.seller.slug)).size,
    inStock: offers.some((o) => o.quantity > 0),
    variantCount: p.variants.length,
  };
}

const compactCard = (c: SearchResultCard) => ({
  slug: c.slug,
  name: c.name,
  brand: c.brand.name,
  category: c.category.name,
  lowestPrice: c.minPrice,
  currency: c.currency,
  offers: c.offerCount,
  inStock: c.inStock,
});

const searchInput = z.object({
  query: z.string().max(100).nullish(),
  category: z.string().max(80).nullish(),
  minPrice: z.number().nonnegative().max(10_000_000).nullish(),
  maxPrice: z.number().positive().max(10_000_000).nullish(),
  attributes: z
    .array(
      z.object({
        key: z.string().max(64),
        value: z.string().max(60).nullish(),
        min: z.number().nonnegative().nullish(),
        max: z.number().nonnegative().nullish(),
      }),
    )
    .max(8)
    .nullish(),
  sort: z.enum(SEARCH_SORTS).nullish(),
  limit: z.number().int().min(1).max(8).nullish(),
});

const searchTool: Tool<typeof searchInput> = {
  name: "search_products",
  description:
    "Search published products. Filters: category slug, price range (TRY), attribute filters by key " +
    "(only keys of the category, see the catalog in the system prompt), sort. Put only words that are " +
    "not a filter into `query`. Returns at most `limit` products with their lowest active offer.",
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string" },
      category: { type: "string" },
      minPrice: { type: "number" },
      maxPrice: { type: "number" },
      attributes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            key: { type: "string" },
            value: { type: "string" },
            min: { type: "number" },
            max: { type: "number" },
          },
          required: ["key"],
        },
      },
      sort: { type: "string", enum: [...SEARCH_SORTS] },
      limit: { type: "integer", minimum: 1, maximum: 8 },
    },
  },
  input: searchInput,
  async run(input, vocabulary) {
    // Same dictionary checks as natural-language search output.
    const { parsed, droppedKeys } = validateAISearch(
      {
        category: input.category ?? null,
        minPrice: input.minPrice ?? null,
        maxPrice: input.maxPrice ?? null,
        brands: [],
        attributes: (input.attributes ?? []).map((a) => ({
          key: a.key,
          value: a.value ?? null,
          min: a.min ?? null,
          max: a.max ?? null,
        })),
        sort: input.sort ?? null,
        text: input.query ?? null,
      },
      vocabulary.dict,
      vocabulary.categories,
      vocabulary.brands,
    );
    // Models sometimes put the category in the free text ("telefon"); the rule-based reader recovers
    // the category and its words are removed from the text search (e.g. "teleskopik" no longer matches).
    if (!parsed.category && parsed.q) {
      const fromText = parseShoppingQuery(
        parsed.q,
        vocabulary.dict,
        vocabulary.categories,
        vocabulary.brands,
      );
      if (fromText.category) {
        parsed.category = fromText.category;
        parsed.q = fromText.q;
        parsed.brands = parsed.brands?.length ? parsed.brands : fromText.brands;
        parsed.minPrice ??= fromText.minPrice;
        parsed.maxPrice ??= fromText.maxPrice;
        if (!parsed.attributes.length) parsed.attributes = fromText.attributes;
      }
    }
    const result = await searchProducts(toSearchFilters(parsed));
    const cards = result.items.slice(0, input.limit ?? 6);
    return {
      content: { total: result.total, products: cards.map(compactCard), ignoredAttributeKeys: droppedKeys },
      cards,
    };
  },
};

const detailInput = z.object({ slug });
const detailTool: Tool<typeof detailInput> = {
  name: "get_product_details",
  description: "Details of one published product: variants, specifications and active seller offers.",
  inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"] },
  input: detailInput,
  async run({ slug }) {
    const p = await getPublishedProduct(slug);
    if (!p) return { content: { error: "not_found" }, cards: [] };
    return {
      content: {
        slug: p.slug,
        name: p.name,
        brand: p.brand.name,
        category: p.category.name,
        warrantyMonths: p.warrantyMonths,
        variants: p.variants.map((v) => ({
          name: v.name,
          specs: v.attributes.map((a) => `${a.label}: ${a.value}`),
          offers: v.offers.slice(0, 5).map((o) => ({
            seller: o.seller.name,
            price: o.price,
            currency: o.currency,
            stock: o.quantity === 0 ? "out_of_stock" : o.lowStock ? "low" : "in_stock",
          })),
        })),
      },
      cards: [cardFromDetail(p)],
    };
  },
};

const compareInput = z.object({ slugs: z.array(slug).min(2).max(4) });
const compareTool: Tool<typeof compareInput> = {
  name: "compare_products",
  description: "Compare 2–4 published products (their default variants) attribute by attribute.",
  inputSchema: {
    type: "object",
    properties: { slugs: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 } },
    required: ["slugs"],
  },
  input: compareInput,
  async run({ slugs }) {
    const products = (await Promise.all(slugs.map((s) => getPublishedProduct(s)))).filter(
      (p): p is ProductDetail => p !== null,
    );
    const variantIds = products.map((p) => p.variants[0]?.id).filter((id): id is string => !!id);
    const cmp = await getComparison(variantIds);
    return {
      content: {
        products: cmp.items.map((i) => ({
          name: i.product.name,
          variant: i.variantName,
          lowestPrice: i.bestOffer?.price ?? null,
          seller: i.bestOffer?.seller ?? null,
        })),
        rows: cmp.rows.map((r) => ({
          attribute: r.label,
          values: r.values.map((v) => v ?? "—"),
          differs: r.differs,
        })),
        notFound: slugs.length - products.length,
      },
      cards: products.map(cardFromDetail),
    };
  },
};

const historyInput = z.object({ slug });
const historyTool: Tool<typeof historyInput> = {
  name: "get_price_history",
  description:
    "Recorded lowest-price history (last 365 days) of a published product's default variant. " +
    "Says so when there is not enough data.",
  inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"] },
  input: historyInput,
  async run({ slug }) {
    const p = await getPublishedProduct(slug);
    if (!p) return { content: { error: "not_found" }, cards: [] };
    const [h] = await getProductPriceHistory(null, p.id);
    const points = h?.points ?? [];
    if (points.length < 2)
      return { content: { product: p.name, enoughData: false }, cards: [cardFromDetail(p)] };
    const prices = points.map((x) => toMoney(x.price));
    const lowest = prices.reduce((a, b) => (b.lessThan(a) ? b : a));
    const highest = prices.reduce((a, b) => (b.greaterThan(a) ? b : a));
    return {
      content: {
        product: p.name,
        variant: h!.variantName,
        enoughData: true,
        first: points[0],
        last: points.at(-1),
        lowest: lowest.toFixed(2),
        highest: highest.toFixed(2),
        changes: points.length - 1,
        currency: h!.currency,
      },
      cards: [cardFromDetail(p)],
    };
  },
};

const stockInput = z.object({ slug });
const stockTool: Tool<typeof stockInput> = {
  name: "get_stock_status",
  description:
    "Stock situation per variant and seller for a published product (in stock / low / out of stock).",
  inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"] },
  input: stockInput,
  async run({ slug }) {
    const p = await getPublishedProduct(slug);
    if (!p) return { content: { error: "not_found" }, cards: [] };
    return {
      content: {
        product: p.name,
        variants: p.variants.map((v) => ({
          name: v.name,
          sellers: v.offers.map((o) => ({
            seller: o.seller.name,
            stock: o.quantity === 0 ? "out_of_stock" : o.lowStock ? "low" : "in_stock",
          })),
        })),
      },
      cards: [cardFromDetail(p)],
    };
  },
};

export const ASSISTANT_TOOLS = [searchTool, detailTool, compareTool, historyTool, stockTool] as const;

export function toolDefinitions(): ToolDefinition[] {
  return ASSISTANT_TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
}

/** Runs a tool call from the model. Unknown tools and invalid input become an error result. */
export async function runTool(
  name: string,
  rawInput: unknown,
  vocabulary: QueryVocabulary,
): Promise<ToolResult> {
  const tool = ASSISTANT_TOOLS.find((t) => t.name === name);
  if (!tool) return { content: { error: "unknown_tool" }, cards: [] };
  const parsed = (tool.input as z.ZodType).safeParse(rawInput);
  if (!parsed.success) return { content: { error: "invalid_input" }, cards: [] };
  try {
    return await (tool.run as (i: unknown, v: QueryVocabulary) => Promise<ToolResult>)(
      parsed.data,
      vocabulary,
    );
  } catch (error) {
    if (error instanceof z.ZodError) return { content: { error: "invalid_input" }, cards: [] };
    throw error;
  }
}
