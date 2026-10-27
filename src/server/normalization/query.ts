import Decimal from "decimal.js";
import type { AttributeFilter, SearchSort } from "@/validators/search";
import { VALUE_ALIASES } from "./dictionary";
import { normalizeAttribute } from "./pipeline";
import { escapeRegExp, foldText } from "./text";
import type { NormalizationDictionary } from "./types";

// Rule-based reading of a shopping query ("16 GB RAM ve 512 GB SSD olan laptoplar",
// "30 bin TL altı telefon"). Pure and deterministic: it is the fallback when AI is off and the
// validator for AI output uses the same normalization engine. Anything it does not understand
// stays as free text; nothing is guessed.

export type QueryCategory = { slug: string; name: string; filterableKeys: ReadonlySet<string> };
export type QueryBrand = { slug: string; name: string };

export type Understood =
  | { kind: "category"; slug: string; label: string }
  | { kind: "brand"; slug: string; label: string }
  | { kind: "price"; min?: string; max?: string }
  | { kind: "attribute"; key: string; label: string; display: string }
  | { kind: "sort"; sort: SearchSort }
  | { kind: "text"; text: string };

export type ParsedQuery = {
  category?: string;
  brands?: string[];
  minPrice?: string;
  maxPrice?: string;
  sort?: SearchSort;
  attributes: AttributeFilter[];
  /** Words that were not understood (searched as text). */
  q?: string;
  understood: Understood[];
};

// Folded keywords per category slug (plural/case suffixes are matched as prefixes).
export const CATEGORY_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  "dizustu-bilgisayar": ["dizustu bilgisayar", "dizustu", "laptop", "notebook"],
  "akilli-telefon": ["akilli telefon", "cep telefonu", "telefon", "smartphone"],
  tablet: ["tablet"],
  monitor: ["monitor"],
  "kisisel-bakim": ["kisisel bakim", "tiras makinesi", "sac kurutma", "epilasyon", "dis fircasi"],
  "giyim-moda": ["giyim", "tisort", "gomlek", "kazak", "pantolon", "elbise", "mont", "ceket"],
  "kozmetik-makyaj": ["kozmetik", "makyaj", "ruj", "fondoten", "maskara", "parfum"],
  "ev-bakim-temizlik": ["temizlik", "deterjan", "supurge", "mop", "ev bakim"],
  // Technology catalog (ADR-034); category names are matched as well.
  "bilgisayar-bilesenleri": ["bilgisayar bileseni", "donanim"],
  islemci: ["islemci", "cpu"],
  "ekran-karti": ["ekran karti", "grafik karti"],
  anakart: ["anakart"],
  "guc-kaynagi": ["guc kaynagi", "psu"],
  "bilgisayar-kasasi": ["bilgisayar kasasi", "kasa"],
  "hazir-bilgisayar": ["masaustu bilgisayar", "hazir bilgisayar"],
  klavye: ["klavye"],
  "mouse-aksesuar": ["mouse", "fare"],
  "kulaklik-ses": ["kulaklik", "hoparlor"],
  mikrofon: ["mikrofon"],
  "ag-ekipmanlari": ["ag cihazi", "wifi"],
  "yazici-ofis": ["yazici"],
  "guc-sarj": ["sarj cihazi", "sarj aleti"],
  "yazilim-dijital": ["yazilim", "lisans"],
};

const STOPWORDS = new Set([
  "ve",
  "ile",
  "olan",
  "olsun",
  "icin",
  "uygun",
  "bir",
  "en",
  "cok",
  "az",
  "da",
  "de",
  "mi",
  "var",
  "istiyorum",
  "ariyorum",
  "lazim",
  "oneri",
  "onerir",
  "misin",
  "bana",
  "goster",
  "urun",
  "urunler",
  "tl",
  "lira",
  "fiyatli",
  "fiyat",
  "fiyati",
  "arasi",
  "arasinda",
  "alti",
  "altinda",
  "ustu",
  "uzeri",
  "kadar",
  "model",
  "modeller",
  "modelleri",
  "kapasiteli",
  "hafizali",
]);

const NUM = String.raw`(\d+(?:[.,]\d+)*)\s*(bin|k)?`;
const CURRENCY = String.raw`(?:tl|lira|₺)(?:'?(?:den|dan|ye|ya))?`;

function priceValue(num: string, thousand: string | undefined): string | null {
  // In a price, "30.000" groups thousands and "1,5" (bin) is a decimal.
  const plain = num.includes(",") ? num.replace(/\./g, "").replace(",", ".") : num.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$/.test(plain)) return null;
  const v = new Decimal(plain).times(thousand ? 1000 : 1);
  if (v.lessThanOrEqualTo(0) || v.greaterThan(10_000_000)) return null;
  return v.toDecimalPlaces(2).toFixed();
}

type Span = { start: number; end: number };

function consume(text: string, re: RegExp, spans: Span[]): RegExpExecArray | null {
  const m = re.exec(text);
  if (m) spans.push({ start: m.index, end: m.index + m[0].length });
  return m;
}

function maskSpans(text: string, spans: Span[]): string {
  let out = text;
  for (const s of spans) out = out.slice(0, s.start) + " ".repeat(s.end - s.start) + out.slice(s.end);
  return out;
}

/** Whole-word match that also accepts Turkish suffixes on the last word ("laptoplar", "telefonu"). */
function findKeyword(text: string, keyword: string): Span | null {
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(keyword)}\\p{L}{0,5}(?![\\p{L}\\p{N}])`, "u");
  const m = re.exec(text);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}

export function parseShoppingQuery(
  input: string,
  dict: NormalizationDictionary,
  categories: readonly QueryCategory[],
  brands: readonly QueryBrand[],
): ParsedQuery {
  let text = foldText(input).slice(0, 200);
  const result: ParsedQuery = { attributes: [], understood: [] };
  const spans: Span[] = [];

  // 1. Price: ranges first, then upper and lower bounds.
  const range = consume(
    text,
    new RegExp(`${NUM}\\s*(?:${CURRENCY})?\\s*(?:-|ile)\\s*${NUM}\\s*(?:${CURRENCY})?\\s*arasi\\p{L}*`, "u"),
    spans,
  );
  if (range) {
    const min = priceValue(range[1]!, range[2] ?? range[4]);
    const max = priceValue(range[3]!, range[4]);
    if (min && max && new Decimal(min).lessThanOrEqualTo(max)) {
      result.minPrice = min;
      result.maxPrice = max;
    }
  } else {
    const max =
      consume(
        text,
        new RegExp(`(?:en fazla|en cok|max(?:imum)?)\\s*${NUM}\\s*(?:${CURRENCY})?`, "u"),
        spans,
      ) ??
      consume(
        text,
        new RegExp(
          `${NUM}\\s*(?:${CURRENCY})?\\s*(?:alti|altinda|altindaki|asagi|asagisi|ucuz|kadar)\\b`,
          "u",
        ),
        spans,
      );
    if (max && (max[2] || /tl|lira|₺/.test(max[0]))) {
      const v = priceValue(max[1]!, max[2]);
      if (v) result.maxPrice = v;
    } else if (max) spans.pop();
    const min = consume(
      text,
      new RegExp(`${NUM}\\s*(?:${CURRENCY})?\\s*(?:ustu|uzeri|ustunde|uzerinde|fazla)\\b`, "u"),
      spans,
    );
    if (min && (min[2] || /tl|lira|₺/.test(min[0]))) {
      const v = priceValue(min[1]!, min[2]);
      if (v) result.minPrice = v;
    } else if (min) spans.pop();
  }
  if (result.minPrice || result.maxPrice) {
    result.understood.push({ kind: "price", min: result.minPrice, max: result.maxPrice });
  }
  text = maskSpans(text, spans);
  spans.length = 0;

  // 2. Sort.
  const sorts: [RegExp, SearchSort][] = [
    [/\ben (?:ucuz|dusuk fiyatli|uygun fiyatli)\b|\bucuzdan pahaliya\b/u, "price_asc"],
    [/\ben pahali\b|\bpahalidan ucuza\b/u, "price_desc"],
    [/\ben yeni\b|\byeni (?:cikan|gelen)\p{L}*/u, "newest"],
  ];
  for (const [re, sort] of sorts) {
    if (consume(text, re, spans)) {
      result.sort = sort;
      result.understood.push({ kind: "sort", sort });
      break;
    }
  }
  text = maskSpans(text, spans);
  spans.length = 0;

  // 3. Category (longest keyword wins).
  let best: { slug: string; span: Span; len: number } | null = null;
  for (const c of categories) {
    for (const kw of [foldText(c.name), ...(CATEGORY_KEYWORDS[c.slug] ?? [])]) {
      const span = findKeyword(text, kw);
      if (span && (!best || kw.length > best.len)) best = { slug: c.slug, span, len: kw.length };
    }
  }
  const category = best ? categories.find((c) => c.slug === best.slug) : undefined;
  if (best && category) {
    result.category = category.slug;
    result.understood.push({ kind: "category", slug: category.slug, label: category.name });
    spans.push(best.span);
    text = maskSpans(text, spans);
    spans.length = 0;
  }

  // 4. Brands.
  for (const b of brands) {
    const span = findKeyword(text, foldText(b.name));
    if (!span) continue;
    result.brands = [...(result.brands ?? []), b.slug];
    result.understood.push({ kind: "brand", slug: b.slug, label: b.name });
    spans.push(span);
  }
  text = maskSpans(text, spans);
  spans.length = 0;

  // 5. Attributes — only with a category, because filters apply to its dictionary.
  if (category) {
    const ctx = { categoryId: category.slug, categoryKeys: category.filterableKeys };
    const aliases = dict.aliases
      .filter(
        (a) =>
          (a.categoryId === null || a.categoryId === category.slug) && category.filterableKeys.has(a.key),
      )
      .sort((a, b) => b.alias.length - a.alias.length);
    const taken = new Set<string>();

    for (const alias of aliases) {
      if (taken.has(alias.key)) continue;
      const def = dict.attributes.get(alias.key)!;
      if (def.dataType === "NUMBER") {
        // "16 gb ram" / "ram 16 gb" / "en az 16 gb ram"
        const a = escapeRegExp(alias.alias);
        const re = new RegExp(
          `(en az\\s+)?(\\d+(?:[.,]\\d+)?\\s*\\p{L}{0,8})\\s+${a}\\b|\\b${a}\\s+(en az\\s+)?(\\d+(?:[.,]\\d+)?\\s*\\p{L}{0,8})`,
          "u",
        );
        const m = re.exec(text);
        if (!m) continue;
        const atLeast = !!(m[1] ?? m[3]);
        const value = (m[2] ?? m[4])!;
        const o = normalizeAttribute({ name: alias.alias, value }, dict, ctx);
        if (o.kind !== "accepted" || o.value.valueNumber === null) continue;
        result.attributes.push(
          atLeast
            ? { key: alias.key, kind: "range", min: o.value.valueNumber }
            : { key: alias.key, kind: "values", values: [o.value.valueNumber] },
        );
        result.understood.push({
          kind: "attribute",
          key: alias.key,
          label: def.label,
          display: atLeast ? `≥ ${o.value.displayValue}` : o.value.displayValue,
        });
        taken.add(alias.key);
        spans.push({ start: m.index, end: m.index + m[0].length });
        text = maskSpans(text, spans);
        spans.length = 0;
      } else if (def.dataType === "ENUM") {
        // "m beden" / "beden m"
        const a = escapeRegExp(alias.alias);
        const m = new RegExp(`(\\S+)\\s+${a}(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}])${a}\\s+(\\S+)`, "u").exec(
          text,
        );
        if (!m) continue;
        const o = normalizeAttribute({ name: alias.alias, value: (m[1] ?? m[2])! }, dict, ctx);
        if (o.kind !== "accepted" || o.value.valueText === null) continue;
        result.attributes.push({ key: alias.key, kind: "values", values: [o.value.valueText] });
        result.understood.push({
          kind: "attribute",
          key: alias.key,
          label: def.label,
          display: o.value.displayValue,
        });
        taken.add(alias.key);
        spans.push({ start: m.index, end: m.index + m[0].length });
        text = maskSpans(text, spans);
        spans.length = 0;
      } else if (def.dataType === "BOOLEAN") {
        const span = findKeyword(text, alias.alias);
        if (!span) continue;
        const negated = /^\s*(yok|olmayan|olmasin|desteksiz)/u.test(text.slice(span.end));
        result.attributes.push({ key: alias.key, kind: "bool", value: !negated });
        result.understood.push({
          kind: "attribute",
          key: alias.key,
          label: def.label,
          display: negated ? "Yok" : "Var",
        });
        taken.add(alias.key);
        spans.push(span);
        text = maskSpans(text, spans);
        spans.length = 0;
      }
    }

    // A quantity whose unit fits exactly one filterable attribute ("144 hz monitör").
    for (const m of [...text.matchAll(/(?<![\p{L}\d])\d+(?:[.,]\d+)?\s*\p{L}{1,6}(?![\p{L}\d])/gu)]) {
      const o = normalizeAttribute({ name: "", value: m[0] }, dict, ctx);
      if (o.kind !== "review" || o.reason !== "ATTRIBUTE_INFERRED" || taken.has(o.attributeKey)) continue;
      if (o.value.valueNumber === null) continue;
      const def = dict.attributes.get(o.attributeKey)!;
      result.attributes.push({ key: o.attributeKey, kind: "values", values: [o.value.valueNumber] });
      result.understood.push({
        kind: "attribute",
        key: o.attributeKey,
        label: def.label,
        display: o.value.displayValue,
      });
      taken.add(o.attributeKey);
      spans.push({ start: m.index, end: m.index + m[0].length });
    }
    text = maskSpans(text, spans);
    spans.length = 0;

    // ENUM values named directly ("siyah laptop", "ips monitör").
    for (const key of category.filterableKeys) {
      const def = dict.attributes.get(key);
      if (!def || def.dataType !== "ENUM" || taken.has(key)) continue;
      const candidates: [string, string][] = [
        ...def.allowedValues.map((v): [string, string] => [foldText(v), v]),
        ...Object.entries(VALUE_ALIASES[key] ?? {}).filter(([, v]) => def.allowedValues.includes(v)),
      ].sort((a, b) => b[0].length - a[0].length);
      for (const [needle, value] of candidates) {
        if (needle.length < 2) continue;
        const span = findKeyword(text, needle);
        if (!span) continue;
        result.attributes.push({ key, kind: "values", values: [value] });
        result.understood.push({ kind: "attribute", key, label: def.label, display: value });
        taken.add(key);
        spans.push(span);
        text = maskSpans(text, spans);
        spans.length = 0;
        break;
      }
    }
  }

  // 6. Leftover words → free text.
  const rest = text
    .split(/\s+/)
    .filter((w) => w && !STOPWORDS.has(w) && !/^[.,%'-]+$/.test(w))
    .join(" ");
  if (rest) {
    result.q = rest;
    result.understood.push({ kind: "text", text: rest });
  }
  return result;
}
