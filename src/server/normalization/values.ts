import Decimal from "decimal.js";
import { BOOLEAN_FALSE, BOOLEAN_TRUE, VALUE_ALIASES } from "./dictionary";
import { foldText } from "./text";

export type ParsedNumber =
  { ok: true; value: Decimal } | { ok: false; error: "INVALID_NUMBER" | "AMBIGUOUS_NUMBER" };

/**
 * Parses one number token. Comma is the Turkish decimal separator; dots/commas grouping exactly
 * three digits are thousands separators only when the format is unambiguous:
 *   "15,6" → 15.6 · "15.6" → 15.6 · "1.000,5" → 1000.5 · "1,000.5" → 1000.5 · "1.000.000" → 1e6
 *   "1.000" / "1,000" → AMBIGUOUS (one thousand or one?) — never guessed.
 */
export function parseNumberToken(token: string): ParsedNumber {
  if (/^\d+$/.test(token)) return { ok: true, value: new Decimal(token) };

  const single = /^(\d+)([.,])(\d+)$/.exec(token);
  if (single) {
    const [, int, , frac] = single;
    if (frac!.length === 3 && !/^0+$/.test(int!)) return { ok: false, error: "AMBIGUOUS_NUMBER" };
    return { ok: true, value: new Decimal(`${int}.${frac}`) };
  }
  // Turkish grouping: 1.234.567 or 1.234,5
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(token)) {
    return { ok: true, value: new Decimal(token.replace(/\./g, "").replace(",", ".")) };
  }
  // English grouping: 1,234,567 or 1,234.5
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(token)) {
    return { ok: true, value: new Decimal(token.replace(/,/g, "")) };
  }
  return { ok: false, error: "INVALID_NUMBER" };
}

export type NumberExtraction =
  | { ok: true; value: Decimal; unitSymbol: string | null; rest: string }
  | { ok: false; error: "INVALID_NUMBER" | "AMBIGUOUS_NUMBER" | "MULTIPLE_VALUES" };

// A number not glued to a preceding letter ("ddr5", "i7" are not numbers), optional unit right
// after it: letters (with an optional dot) or inch quote marks.
const NUMBER_RE = /(?<![\p{L}\d.,])\d+(?:[.,]\d+)*(?![\d])/gu;
const UNIT_RE = /^\s*(''|"|”|″|\p{L}+\.?)/u;

/** Extracts exactly one number and the unit symbol that follows it from a folded value. */
export function extractNumber(folded: string): NumberExtraction {
  const matches = [...folded.matchAll(NUMBER_RE)];
  if (matches.length === 0) return { ok: false, error: "INVALID_NUMBER" };
  if (matches.length > 1) return { ok: false, error: "MULTIPLE_VALUES" };

  const m = matches[0]!;
  // "-8 GB" is negative; "i7-13700" is not (the dash follows a letter or digit).
  if (/(^|[^\p{L}\d])-\s*$/u.test(folded.slice(0, m.index))) return { ok: false, error: "INVALID_NUMBER" };
  const parsed = parseNumberToken(m[0]);
  if (!parsed.ok) return parsed;

  const after = folded.slice(m.index + m[0].length);
  const unit = UNIT_RE.exec(after);
  const unitSymbol = unit ? unit[1]!.replace(/\.$/, "") : null;
  const restAfter = unit ? after.slice(unit[0].length) : after;
  const rest = `${folded.slice(0, m.index)} ${restAfter}`.replace(/\s+/g, " ").trim();
  return { ok: true, value: parsed.value, unitSymbol, rest };
}

export function parseBoolean(folded: string): boolean | null {
  const v = folded.replace(/[.!]+$/, "").trim();
  if (BOOLEAN_TRUE.includes(v)) return true;
  if (BOOLEAN_FALSE.includes(v)) return false;
  return null;
}

/** Matches an ENUM value: allowed values (folded) first, then the attribute's value synonyms. */
export function matchEnum(
  key: string,
  folded: string,
  allowed: readonly string[],
): { value: string; via: "exact" | "alias" } | null {
  const exact = allowed.find((a) => foldText(a) === folded);
  if (exact) return { value: exact, via: "exact" };
  const synonym = VALUE_ALIASES[key]?.[folded];
  if (synonym && allowed.includes(synonym)) return { value: synonym, via: "alias" };
  return null;
}
