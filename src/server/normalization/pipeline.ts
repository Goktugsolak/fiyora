import Decimal from "decimal.js";
import { toTypedAttributeValue, type TypedAttributeValue } from "@/server/catalog/attribute-value";
import { cleanValue, findWords, foldText } from "./text";
import {
  AUTO_ACCEPT_THRESHOLD,
  type DictionaryAlias,
  type DictionaryAttribute,
  type NormalizationContext,
  type NormalizationDictionary,
  type NormalizationOutcome,
  type RawAttribute,
  type ReasonCode,
} from "./types";
import {
  conversionId,
  findUnit,
  isKnownUnitSymbol,
  NUMBER_RULES,
  toCanonical,
  UNIT_SYSTEMS,
  type UnitSystem,
} from "./units";
import { extractNumber, matchEnum, parseBoolean } from "./values";

// Rule-based pipeline (requirements §9.1, ADR-011):
//   clean → resolve attribute (name alias, alias inside the value, or unit inference)
//   → category check → parse value by data type → unit conversion → range/type validation
//   → confidence. Results below AUTO_ACCEPT_THRESHOLD go to admin review; inputs without a safe
//   interpretation are rejected without a suggestion (never guessed).

type Resolution =
  | {
      ok: true;
      key: string;
      /** Folded value with the attribute's own alias words removed. */
      value: string;
      /** Folded value as entered ("tek beden" must not lose "beden"). */
      full: string;
      confidence: number;
      /** Forces review. */
      reason: ReasonCode | null;
      /** Explains a review caused only by low confidence. */
      fallback: ReasonCode;
    }
  | { ok: false; reason: ReasonCode; key: string | null };

const reject = (reason: ReasonCode, attributeKey: string | null = null): NormalizationOutcome => ({
  kind: "rejected",
  attributeKey,
  ruleId: `reject.${reason.toLowerCase()}`,
  confidence: 0,
  reason,
});

function result(
  key: string,
  value: TypedAttributeValue,
  unit: string | null,
  ruleId: string,
  confidence: number,
  reason: ReasonCode | null,
  fallback: ReasonCode,
): NormalizationOutcome {
  const c = Math.round(Math.max(0, Math.min(1, confidence)) * 100) / 100;
  const accepted = c >= AUTO_ACCEPT_THRESHOLD && reason === null;
  return {
    kind: accepted ? "accepted" : "review",
    attributeKey: key,
    value,
    unit,
    ruleId,
    confidence: c,
    // A review always carries a reason so the queue can explain it.
    reason: accepted ? null : (reason ?? fallback),
  };
}

/** Aliases usable in this category: category-specific ones first, then global ones. */
function usableAliases(dict: NormalizationDictionary, ctx: NormalizationContext): DictionaryAlias[] {
  const own = dict.aliases.filter((a) => a.categoryId !== null && a.categoryId === ctx.categoryId);
  const global = dict.aliases.filter((a) => a.categoryId === null);
  return [...own, ...global];
}

/** Whole-word alias occurrences in `text`, longest first, without overlaps. */
function aliasesIn(text: string, aliases: readonly DictionaryAlias[]) {
  const found: { alias: DictionaryAlias; start: number; end: number }[] = [];
  const sorted = [...aliases].sort((a, b) => b.alias.length - a.alias.length);
  for (const alias of sorted) {
    const start = findWords(text, alias.alias);
    if (start < 0) continue;
    const end = start + alias.alias.length;
    if (found.some((f) => start < f.end && end > f.start)) continue;
    found.push({ alias, start, end });
  }
  return found;
}

function removeRanges(text: string, ranges: { start: number; end: number }[]): string {
  let out = text;
  for (const r of [...ranges].sort((a, b) => b.start - a.start))
    out = out.slice(0, r.start) + " " + out.slice(r.end);
  return out.replace(/\s+/g, " ").trim();
}

function stripUnitWords(name: string): string {
  return name
    .split(" ")
    .filter((w) => !isKnownUnitSymbol(w))
    .join(" ")
    .trim();
}

function resolveAttribute(
  raw: RawAttribute,
  dict: NormalizationDictionary,
  ctx: NormalizationContext,
): Resolution {
  const aliases = usableAliases(dict, ctx);
  const name = foldText(raw.name);
  const value = foldText(raw.value);
  const inValue = aliasesIn(value, aliases);

  if (name) {
    // 1) exact alias ("ram kapasitesi"), also with unit hints removed ("ekran boyutu inc").
    const exact =
      aliases.find((a) => a.alias === name) ?? aliases.find((a) => a.alias === stripUnitWords(name));
    let key: string | null = exact?.key ?? null;
    let confidence = 1;
    let fallback: ReasonCode = "EXTRA_TEXT";
    if (!key) {
      // 2) the name contains exactly one attribute's alias ("toplam ram kapasitesi").
      const keys = new Set(aliasesIn(name, aliases).map((f) => f.alias.key));
      if (keys.size > 1) return { ok: false, reason: "AMBIGUOUS_ATTRIBUTE", key: null };
      if (keys.size === 0) return { ok: false, reason: "UNKNOWN_ATTRIBUTE", key: null };
      key = [...keys][0]!;
      confidence = 0.9;
      fallback = "PARTIAL_NAME_MATCH";
    }
    // The value naming another attribute ("Bellek: 512 GB SSD") is a contradiction.
    const other = inValue.find((f) => f.alias.key !== key);
    if (other) return { ok: false, reason: "CONFLICTING_ATTRIBUTE", key: null };
    const sameKey = inValue.filter((f) => f.alias.key === key);
    return {
      ok: true,
      key,
      value: removeRanges(value, sameKey),
      full: value,
      confidence,
      reason: null,
      fallback,
    };
  }

  // No name: the value has to name the attribute ("16 GB RAM", "RAM 16GB", "5G destekli").
  const keys = new Set(inValue.map((f) => f.alias.key));
  if (keys.size > 1) return { ok: false, reason: "AMBIGUOUS_ATTRIBUTE", key: null };
  if (keys.size === 1) {
    return {
      ok: true,
      key: [...keys][0]!,
      value: removeRanges(value, inValue),
      full: value,
      confidence: 0.95,
      reason: null,
      fallback: "EXTRA_TEXT",
    };
  }

  // Last resort: a unit that only one attribute of the category can have ("15,6 inç" in laptops).
  const num = extractNumber(value);
  if (num.ok && num.unitSymbol) {
    const candidates = [...dict.attributes.values()].filter((a) => {
      if (ctx.categoryKeys && !ctx.categoryKeys.has(a.key)) return false;
      const rule = NUMBER_RULES[a.key];
      return !!rule && !!findUnit(UNIT_SYSTEMS[rule.system], num.unitSymbol!);
    });
    if (candidates.length === 1) {
      return {
        ok: true,
        key: candidates[0]!.key,
        value,
        full: value,
        confidence: 0.6,
        reason: "ATTRIBUTE_INFERRED",
        fallback: "ATTRIBUTE_INFERRED",
      };
    }
    if (candidates.length > 1) return { ok: false, reason: "AMBIGUOUS_ATTRIBUTE", key: null };
  }
  return { ok: false, reason: "UNKNOWN_ATTRIBUTE", key: null };
}

function normalizeNumber(
  def: DictionaryAttribute,
  folded: string,
  base: number,
  baseReason: ReasonCode | null,
  baseFallback: ReasonCode,
): NormalizationOutcome {
  const num = extractNumber(folded);
  if (!num.ok) return reject(num.error, def.key);
  if (num.value.isNegative()) return reject("INVALID_NUMBER", def.key);

  const rule = NUMBER_RULES[def.key];
  const system: UnitSystem | null =
    rule && UNIT_SYSTEMS[rule.system].canonical === def.canonicalUnit ? UNIT_SYSTEMS[rule.system] : null;

  let confidence = base;
  let reason = baseReason;
  let fallback = baseFallback;
  let canonical: Decimal;
  let ruleId: string;

  if (system && rule) {
    let unit = num.unitSymbol ? findUnit(system, num.unitSymbol) : undefined;
    let rest = num.rest;
    if (num.unitSymbol && !unit) {
      // A unit of another quantity ("16 kg" as RAM) is wrong; an ordinary word ("15,6 fhd") is not a unit.
      if (isKnownUnitSymbol(num.unitSymbol)) return reject("UNIT_NOT_ALLOWED", def.key);
      rest = `${num.unitSymbol} ${rest}`.trim();
    }
    if (!unit) {
      unit = findUnit(system, foldText(system.canonical))!;
      confidence = Math.min(confidence, 0.9);
      fallback = "UNIT_ASSUMED";
      if (!rule.assumeUnit) {
        confidence = Math.min(confidence, 0.6);
        reason ??= "UNIT_ASSUMED";
      }
      ruleId = `${def.key}.unit.assumed`;
    } else {
      const conv = conversionId(unit, system);
      ruleId = `${def.key}.unit.${conv || "canonical"}`;
    }
    if (rest) confidence *= 0.95;

    const raw = num.value.times(unit.toCanonical);
    if (rule.integer && !raw.isInteger()) {
      reason = "NOT_INTEGER";
      confidence = Math.min(confidence, 0.5);
    }
    const conv = toCanonical(num.value, unit, rule);
    canonical = conv.value;
    if (!conv.exact) confidence *= 0.95;
    if (canonical.lessThan(rule.min) || canonical.greaterThan(rule.max)) {
      reason = "OUT_OF_RANGE";
      confidence = Math.min(confidence, 0.5);
    }
  } else {
    // Attribute without a unit table: only its own canonical unit (or none) is understood.
    if (num.unitSymbol && num.unitSymbol !== foldText(def.canonicalUnit ?? "")) {
      return reject("UNIT_NOT_ALLOWED", def.key);
    }
    canonical = num.value;
    ruleId = `${def.key}.number`;
    if (!num.unitSymbol && def.canonicalUnit) {
      confidence = Math.min(confidence, 0.9);
      fallback = "UNIT_ASSUMED";
    }
    if (num.rest) confidence *= 0.95;
  }

  const typed = toTypedAttributeValue(def, canonical.toFixed());
  if (!typed.ok) return reject("INVALID_NUMBER", def.key);
  return result(def.key, typed.value, def.canonicalUnit, ruleId, confidence, reason, fallback);
}

/** Normalizes one raw attribute. Pure and deterministic. */
export function normalizeAttribute(
  raw: RawAttribute,
  dict: NormalizationDictionary,
  ctx: NormalizationContext,
): NormalizationOutcome {
  if (!cleanValue(raw.value)) return reject("EMPTY_VALUE");

  const res = resolveAttribute(raw, dict, ctx);
  if (!res.ok) return reject(res.reason, res.key);
  const def = dict.attributes.get(res.key)!;
  if (ctx.categoryKeys && !ctx.categoryKeys.has(def.key)) return reject("NOT_IN_CATEGORY", def.key);

  switch (def.dataType) {
    case "NUMBER":
      return normalizeNumber(def, res.value, res.confidence, res.reason, res.fallback);

    case "BOOLEAN": {
      // "5G destekli" → alias removed → "destekli"; a bare alias ("Şarjlı") means true.
      const b = res.value === "" ? true : parseBoolean(res.value);
      if (b === null) return reject("INVALID_BOOLEAN", def.key);
      const typed = toTypedAttributeValue(def, b);
      if (!typed.ok) return reject("INVALID_BOOLEAN", def.key);
      const confidence = res.value === "" ? Math.min(res.confidence, 0.9) : res.confidence;
      return result(def.key, typed.value, null, `${def.key}.bool`, confidence, res.reason, res.fallback);
    }

    case "ENUM": {
      const m =
        matchEnum(def.key, res.full, def.allowedValues) ?? matchEnum(def.key, res.value, def.allowedValues);
      if (!m) return reject("INVALID_ENUM", def.key);
      const typed = toTypedAttributeValue(def, m.value);
      if (!typed.ok) return reject("INVALID_ENUM", def.key);
      return result(
        def.key,
        typed.value,
        null,
        `${def.key}.value.${m.via}`,
        res.confidence,
        res.reason,
        res.fallback,
      );
    }

    case "TEXT": {
      // Keep the original spelling; aliases were only removed from the folded copy.
      const text = cleanValue(raw.name ? raw.value : stripAliasWords(raw.value, def.key, dict, ctx));
      // A bare quantity ("4 GB") is not a model name: don't store it as text.
      const num = extractNumber(foldText(text));
      if (num.ok && num.unitSymbol && isKnownUnitSymbol(num.unitSymbol) && !num.rest) {
        return reject("INVALID_TEXT", def.key);
      }
      const typed = toTypedAttributeValue(def, text);
      if (!typed.ok) return reject("INVALID_TEXT", def.key);
      return result(def.key, typed.value, null, `${def.key}.text`, res.confidence, res.reason, res.fallback);
    }
  }
}

/** Removes the attribute's alias words from the original text ("İşlemci Intel i5" → "Intel i5"). */
function stripAliasWords(
  text: string,
  key: string,
  dict: NormalizationDictionary,
  ctx: NormalizationContext,
) {
  const words = text.split(/\s+/);
  const aliases = usableAliases(dict, ctx).filter((a) => a.key === key);
  for (const a of aliases.sort((x, y) => y.alias.length - x.alias.length)) {
    const n = a.alias.split(" ").length;
    for (let i = 0; i + n <= words.length; i++) {
      if (foldText(words.slice(i, i + n).join(" ")) === a.alias) {
        words.splice(i, n);
        return words.join(" ");
      }
    }
  }
  return text;
}

/**
 * Normalizes a batch (e.g. one product form). When two lines resolve to the same attribute, the
 * first one wins and the later ones go to review as DUPLICATE_ATTRIBUTE.
 */
export function normalizeBatch(
  rows: readonly RawAttribute[],
  dict: NormalizationDictionary,
  ctx: NormalizationContext,
): NormalizationOutcome[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const outcome = normalizeAttribute(row, dict, ctx);
    if (outcome.kind === "rejected") return outcome;
    if (seen.has(outcome.attributeKey)) {
      return {
        ...outcome,
        kind: "review",
        reason: "DUPLICATE_ATTRIBUTE",
        confidence: Math.min(outcome.confidence, 0.5),
      };
    }
    seen.add(outcome.attributeKey);
    return outcome;
  });
}

/**
 * Splits pasted text into raw attributes: one per line, "Ad: Değer" / "Ad = Değer" / tab separated;
 * a line without a separator is a value without a name ("16 GB RAM").
 */
export function parseRawLines(text: string): RawAttribute[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^([^:=\t]{1,80}?)\s*(?::|=|\t)\s*(.*)$/.exec(line);
      return m ? { name: m[1]!.trim(), value: m[2]!.trim() } : { name: "", value: line };
    });
}
