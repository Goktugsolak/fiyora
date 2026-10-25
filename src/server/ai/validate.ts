import Decimal from "decimal.js";
import { z } from "zod";
import { normalizeAttribute } from "@/server/normalization/pipeline";
import type { ParsedQuery, QueryBrand, QueryCategory } from "@/server/normalization/query";
import type {
  NormalizationContext,
  NormalizationDictionary,
  NormalizationOutcome,
} from "@/server/normalization/types";
import { SEARCH_SORTS, type AttributeFilter } from "@/validators/search";

// Validation of model output (SECURITY.md S15). Nothing the model says is used directly: every
// field is checked with Zod, categories/brands must exist, attribute keys must be in the
// category's dictionary, and values go through the same normalization engine as admin input.

// ---------------------------------------------------------------------------------------------
// Natural-language search
// ---------------------------------------------------------------------------------------------

export const aiSearchOutputSchema = z
  .object({
    category: z.string().max(80).nullable(),
    minPrice: z.number().nonnegative().max(10_000_000).nullable(),
    maxPrice: z.number().positive().max(10_000_000).nullable(),
    brands: z.array(z.string().max(80)).max(5),
    attributes: z
      .array(
        z
          .object({
            key: z.string().max(64),
            value: z.string().max(60).nullable(),
            min: z.number().nonnegative().nullable(),
            max: z.number().nonnegative().nullable(),
          })
          .strict(),
      )
      .max(8),
    sort: z.enum(SEARCH_SORTS).nullable(),
    text: z.string().max(100).nullable(),
  })
  .strict();

export const AI_SEARCH_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["category", "minPrice", "maxPrice", "brands", "attributes", "sort", "text"],
  properties: {
    category: { type: ["string", "null"], description: "Category slug from the given list, or null" },
    minPrice: { type: ["number", "null"] },
    maxPrice: { type: ["number", "null"] },
    brands: { type: "array", items: { type: "string" }, description: "Brand slugs from the given list" },
    attributes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "value", "min", "max"],
        properties: {
          key: { type: "string", description: "Attribute key from the category's list only" },
          value: { type: ["string", "null"], description: "Value with unit, e.g. '16 GB'" },
          min: { type: ["number", "null"] },
          max: { type: ["number", "null"] },
        },
      },
    },
    sort: { type: ["string", "null"], enum: [...SEARCH_SORTS, null] },
    text: { type: ["string", "null"], description: "Remaining free-text keywords" },
  },
} as const;

export type ValidatedSearch = { parsed: ParsedQuery; droppedKeys: string[] };

const money = (n: number) => new Decimal(n).toDecimalPlaces(2).toFixed();

/** Throws ZodError on malformed output; drops (and reports) anything outside the dictionary. */
export function validateAISearch(
  raw: unknown,
  dict: NormalizationDictionary,
  categories: readonly QueryCategory[],
  brands: readonly QueryBrand[],
): ValidatedSearch {
  const out = aiSearchOutputSchema.parse(raw);
  const parsed: ParsedQuery = { attributes: [], understood: [] };
  const droppedKeys: string[] = [];

  const category = out.category ? categories.find((c) => c.slug === out.category) : undefined;
  if (category) {
    parsed.category = category.slug;
    parsed.understood.push({ kind: "category", slug: category.slug, label: category.name });
  }
  const brandSlugs = out.brands.filter((b) => brands.some((x) => x.slug === b));
  if (brandSlugs.length) {
    parsed.brands = brandSlugs;
    for (const slug of brandSlugs) {
      parsed.understood.push({ kind: "brand", slug, label: brands.find((b) => b.slug === slug)!.name });
    }
  }
  if (out.minPrice !== null) parsed.minPrice = money(out.minPrice);
  if (out.maxPrice !== null) parsed.maxPrice = money(out.maxPrice);
  if (parsed.minPrice && parsed.maxPrice && new Decimal(parsed.minPrice).greaterThan(parsed.maxPrice)) {
    delete parsed.minPrice;
    delete parsed.maxPrice;
  }
  if (parsed.minPrice || parsed.maxPrice) {
    parsed.understood.push({ kind: "price", min: parsed.minPrice, max: parsed.maxPrice });
  }
  if (out.sort) {
    parsed.sort = out.sort;
    parsed.understood.push({ kind: "sort", sort: out.sort });
  }

  for (const a of out.attributes) {
    const def = dict.attributes.get(a.key);
    if (!category || !def || !category.filterableKeys.has(a.key)) {
      droppedKeys.push(a.key);
      continue;
    }
    const ctx: NormalizationContext = { categoryId: category.slug, categoryKeys: category.filterableKeys };
    let filter: AttributeFilter | null = null;
    let display = "";
    if (a.value !== null) {
      const o = normalizeAttribute({ name: def.label, value: a.value }, dict, ctx);
      if (o.kind === "accepted" && o.attributeKey === a.key) {
        const v = o.value;
        filter =
          v.valueBool !== null
            ? { key: a.key, kind: "bool", value: v.valueBool }
            : { key: a.key, kind: "values", values: [v.valueNumber ?? v.valueText!] };
        display = v.displayValue;
      }
    } else if (def.dataType === "NUMBER" && (a.min !== null || a.max !== null)) {
      filter = {
        key: a.key,
        kind: "range",
        min: a.min !== null ? new Decimal(a.min).toFixed() : undefined,
        max: a.max !== null ? new Decimal(a.max).toFixed() : undefined,
      };
      display = [a.min !== null ? `≥ ${a.min}` : "", a.max !== null ? `≤ ${a.max}` : ""]
        .filter(Boolean)
        .join(" ");
    }
    if (!filter) {
      droppedKeys.push(a.key);
      continue;
    }
    parsed.attributes.push(filter);
    parsed.understood.push({ kind: "attribute", key: a.key, label: def.label, display });
  }

  const text = out.text?.trim();
  if (text) {
    parsed.q = text;
    parsed.understood.push({ kind: "text", text });
  }
  return { parsed, droppedKeys };
}

// ---------------------------------------------------------------------------------------------
// Attribute normalization suggestion
// ---------------------------------------------------------------------------------------------

export const aiAttributeOutputSchema = z
  .object({
    attributeKey: z.string().max(64).nullable(),
    value: z.string().max(100).nullable(),
    unit: z.string().max(20).nullable(),
    explanation: z.string().max(300),
    confidence: z.number().min(0).max(1),
  })
  .strict();

export const AI_ATTRIBUTE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["attributeKey", "value", "unit", "explanation", "confidence"],
  properties: {
    attributeKey: {
      type: ["string", "null"],
      description: "One key from the allowed list, or null if none fits",
    },
    value: { type: ["string", "null"], description: "The value as written, without guessing" },
    unit: { type: ["string", "null"] },
    explanation: { type: "string" },
    confidence: { type: "number", minimum: 0, maximum: 1 },
  },
} as const;

/** AI suggestions are never auto-accepted: their confidence is capped below the threshold. */
export const AI_MAX_CONFIDENCE = 0.89;

export type AIAttributeValidation =
  | { ok: true; outcome: Exclude<NormalizationOutcome, { kind: "rejected" }>; explanation: string }
  | {
      ok: false;
      reason: "INVALID_AI_OUTPUT" | "UNKNOWN_ATTRIBUTE" | "NOT_IN_CATEGORY" | "INVALID_VALUE" | "NO_ANSWER";
    };

export function validateAIAttribute(
  raw: unknown,
  dict: NormalizationDictionary,
  ctx: NormalizationContext,
): AIAttributeValidation {
  const parsed = aiAttributeOutputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "INVALID_AI_OUTPUT" };
  const out = parsed.data;
  if (out.attributeKey === null || out.value === null) return { ok: false, reason: "NO_ANSWER" };
  const def = dict.attributes.get(out.attributeKey);
  if (!def) return { ok: false, reason: "UNKNOWN_ATTRIBUTE" };
  if (ctx.categoryKeys && !ctx.categoryKeys.has(def.key)) return { ok: false, reason: "NOT_IN_CATEGORY" };

  // The value must survive the rule engine for the suggested attribute (units, ranges, enums).
  const text =
    out.unit && !out.value.toLowerCase().includes(out.unit.toLowerCase())
      ? `${out.value} ${out.unit}`
      : out.value;
  const o = normalizeAttribute({ name: def.label, value: text }, dict, ctx);
  if (o.kind === "rejected" || o.attributeKey !== def.key) return { ok: false, reason: "INVALID_VALUE" };
  return {
    ok: true,
    outcome: {
      ...o,
      kind: "review" as const,
      ruleId: `ai.${def.key}`,
      confidence: Math.min(out.confidence, AI_MAX_CONFIDENCE),
      reason: "AI_SUGGESTION",
    },
    explanation: out.explanation,
  };
}
