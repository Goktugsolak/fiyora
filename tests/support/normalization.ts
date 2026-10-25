// Dictionary built from the demo seed definitions (prisma/seed/catalog.ts) without a database:
// category ids are the category slugs. Used by the unit tests and `npm run eval:normalization`.
import Decimal from "decimal.js";
import { attributes, categoryAttributes } from "../../prisma/seed/catalog";
import { buildDictionary, defaultAliasRows } from "../../src/server/normalization/dictionary";
import { normalizeAttribute } from "../../src/server/normalization/pipeline";
import type {
  NormalizationContext,
  NormalizationDictionary,
  NormalizationOutcome,
} from "../../src/server/normalization/types";

export function demoDictionary(): NormalizationDictionary {
  return buildDictionary(
    attributes.map((a) => ({
      key: a.key,
      label: a.label,
      dataType: a.dataType,
      canonicalUnit: a.canonicalUnit ?? null,
      allowedValues: a.allowedValues ?? [],
    })),
    defaultAliasRows((slug) => (slug in categoryAttributes ? slug : undefined)),
  );
}

export function demoContext(categorySlug: string | null): NormalizationContext {
  if (categorySlug === null) return { categoryId: null, categoryKeys: null };
  const rows = categoryAttributes[categorySlug as keyof typeof categoryAttributes];
  if (!rows) throw new Error(`Unknown demo category: ${categorySlug}`);
  return { categoryId: categorySlug, categoryKeys: new Set(rows.map(([key]) => key)) };
}

export type DatasetCase = {
  id: string;
  category: string | null;
  name: string;
  value: string;
  expect: {
    outcome: "accepted" | "review" | "rejected";
    key?: string;
    value?: string | boolean;
    reason?: string;
  };
};

export type CaseResult = {
  case: DatasetCase;
  outcome: NormalizationOutcome;
  pass: boolean;
  /** Auto-accepted although the expected result differs: the failure that must never happen. */
  silentWrong: boolean;
  problems: string[];
};

function typedEquals(outcome: NormalizationOutcome, expected: string | boolean): boolean {
  if (outcome.kind === "rejected") return false;
  const v = outcome.value;
  if (typeof expected === "boolean") return v.valueBool === expected;
  if (v.valueNumber !== null) return new Decimal(v.valueNumber).equals(expected);
  return v.valueText === expected;
}

export function evaluateCase(c: DatasetCase, dict: NormalizationDictionary): CaseResult {
  const outcome = normalizeAttribute({ name: c.name, value: c.value }, dict, demoContext(c.category));
  const problems: string[] = [];
  if (outcome.kind !== c.expect.outcome) problems.push(`outcome ${outcome.kind} ≠ ${c.expect.outcome}`);
  if (c.expect.key && outcome.attributeKey !== c.expect.key) {
    problems.push(`key ${outcome.attributeKey} ≠ ${c.expect.key}`);
  }
  if (c.expect.value !== undefined && !typedEquals(outcome, c.expect.value)) {
    const got = outcome.kind === "rejected" ? "—" : outcome.value.displayValue;
    problems.push(`value ${got} ≠ ${String(c.expect.value)}`);
  }
  if (c.expect.reason && outcome.reason !== c.expect.reason)
    problems.push(`reason ${outcome.reason} ≠ ${c.expect.reason}`);
  const pass = problems.length === 0;
  return { case: c, outcome, pass, silentWrong: !pass && outcome.kind === "accepted", problems };
}

export function evaluateDataset(cases: readonly DatasetCase[], dict = demoDictionary()) {
  const results = cases.map((c) => evaluateCase(c, dict));
  const passed = results.filter((r) => r.pass).length;
  return {
    results,
    total: results.length,
    passed,
    successRate: results.length ? passed / results.length : 0,
    silentWrong: results.filter((r) => r.silentWrong),
  };
}
