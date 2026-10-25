// Shared types of the rule-based normalization engine (ADR-011). Pure: no I/O, no server-only
// import, so the seed script and the evaluation script can run it outside Next.js.
import type { TypedAttributeValue } from "@/server/catalog/attribute-value";

export type AttributeDataType = "NUMBER" | "TEXT" | "BOOLEAN" | "ENUM";

export type DictionaryAttribute = {
  key: string;
  label: string;
  dataType: AttributeDataType;
  canonicalUnit: string | null;
  allowedValues: readonly string[];
};

export type DictionaryAlias = {
  /** Folded with foldText(). */
  alias: string;
  key: string;
  /** null = valid in every category. */
  categoryId: string | null;
};

export type NormalizationDictionary = {
  attributes: ReadonlyMap<string, DictionaryAttribute>;
  aliases: readonly DictionaryAlias[];
};

export type NormalizationContext = {
  categoryId: string | null;
  /** Attribute keys valid in the category (CategoryAttribute). null = no category check. */
  categoryKeys: ReadonlySet<string> | null;
};

export type RawAttribute = { name: string; value: string };

/** Why a result is not auto-accepted. Shown in the review queue (admin.normalization.reasons.*). */
export const REASON_CODES = [
  "EMPTY_VALUE",
  "UNKNOWN_ATTRIBUTE",
  "AMBIGUOUS_ATTRIBUTE",
  "ATTRIBUTE_INFERRED",
  "PARTIAL_NAME_MATCH",
  "CONFLICTING_ATTRIBUTE",
  "NOT_IN_CATEGORY",
  "INVALID_NUMBER",
  "AMBIGUOUS_NUMBER",
  "MULTIPLE_VALUES",
  "UNIT_NOT_ALLOWED",
  "UNIT_ASSUMED",
  "EXTRA_TEXT",
  "OUT_OF_RANGE",
  "NOT_INTEGER",
  "INVALID_BOOLEAN",
  "INVALID_ENUM",
  "INVALID_TEXT",
  "DUPLICATE_ATTRIBUTE",
  "AI_SUGGESTION",
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export type NormalizationOutcome =
  | {
      /** accepted: confidence ≥ AUTO_ACCEPT_THRESHOLD; review: a suggestion an admin must confirm. */
      kind: "accepted" | "review";
      attributeKey: string;
      value: TypedAttributeValue;
      unit: string | null;
      ruleId: string;
      confidence: number;
      reason: ReasonCode | null;
    }
  | {
      /** No safe conversion exists; nothing is suggested (zero silent wrong conversions). */
      kind: "rejected";
      attributeKey: string | null;
      ruleId: string;
      confidence: 0;
      reason: ReasonCode;
    };

export const AUTO_ACCEPT_THRESHOLD = 0.9;
